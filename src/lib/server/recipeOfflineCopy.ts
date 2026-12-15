/**
 * What the installed app keeps in IndexedDB, per recipe: its listing card and its
 * full page, each with a hash of exactly what is sent. The app says which hashes
 * it has and gets the rest.
 *
 * The hash covers the resolved recipe, so editing a base recipe also changes every
 * recipe that builds on it, which a comparison of `updatedAt` would miss.
 */
import { createHash } from 'node:crypto';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { briefQueryConfig, toBrief } from '#lib/server/recipeHelpers.ts';
import { fillMissingRecipeNutrition } from '#lib/server/recipeNutritionCache.ts';
import { POPULATE_DE, POPULATE_EN, recipeDetail } from '#lib/server/recipeDetail.ts';
import { relatedRecipeIds, similarityVersion } from '#lib/server/recipeSimilarityIndex.ts';
import type { OfflineHashes } from '#lib/offline/recipeDiff.ts';
import type { RecipeModelType } from '#types/types.ts';

type Part = { json: string; hash: string };
type Entry = { brief: Part; full: Part };

/** A populated base recipe is repeated in `resolvedRecipe`, which is what the
 *  pages read; keep only its id next to it. */
function dropRepeatedRefs(value: any): any {
	if (Array.isArray(value)) return value.map(dropRepeatedRefs);
	if (!value || typeof value !== 'object') return value;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(value)) {
		out[k] = k === 'baseRecipeRef' && value.resolvedRecipe ? (v as any)?._id : dropRepeatedRefs(v);
	}
	return out;
}

/** The listing card in both languages; `en` is null until the translation is approved. */
async function offlineBrief(recipe: RecipeModelType) {
	const { translations, ...de } = toBrief(recipe, 'rezepte') as any;
	const en = translations?.en;
	const [relatedDe, relatedEn] = await Promise.all([
		relatedRecipeIds(recipe.short_name, 'de'),
		en?.short_name ? relatedRecipeIds(en.short_name, 'en') : []
	]);
	return {
		...de,
		en: en?.translationStatus === 'approved' ? toBrief(recipe, 'recipes') : null,
		related: { de: relatedDe, en: relatedEn }
	};
}

const part = (value: unknown): Part => {
	const json = JSON.stringify(value);
	return { json, hash: createHash('sha256').update(json).digest('base64url').slice(0, 12) };
};

async function build(): Promise<Map<string, Entry>> {
	let fullQuery: any = Recipe.find({});
	for (const p of [...POPULATE_DE, ...POPULATE_EN]) fullQuery = fullQuery.populate(p);
	const [briefs, fulls] = await Promise.all([
		Recipe.find({}, `${briefQueryConfig('rezepte').projection} translations dateModified`).lean<RecipeModelType[]>(),
		fullQuery.lean()
	]);
	const briefById = new Map(briefs.map((b) => [String(b._id), b]));

	const copy = new Map<string, Entry>();
	for (const doc of fulls) {
		const brief = briefById.get(String(doc._id));
		if (!brief) continue; // added between the two queries
		// The nutrition cache is for the listings' macros, which the card has; the
		// bookkeeping fields change without anything on the page changing.
		const { cachedPer100g: _p, cachedTotalGrams: _g, updatedAt: _u, __v, ...recipe } = await recipeDetail(doc);
		copy.set(String(doc._id), {
			brief: part(await offlineBrief(brief)),
			full: part(dropRepeatedRefs(recipe))
		});
	}
	return copy;
}

let current: { version: string; copy: Promise<Map<string, Entry>> } | null = null;

/** Built once and kept until a recipe, or what is suggested next to it, changes. */
async function offlineCopy(): Promise<Map<string, Entry>> {
	await dbConnect();
	await fillMissingRecipeNutrition().catch((e) => console.error('Failed to fill recipe nutrition cache:', e));
	const [related, count, latest] = await Promise.all([
		similarityVersion(),
		Recipe.countDocuments(),
		Recipe.findOne({}, 'updatedAt').sort({ updatedAt: -1 }).lean<{ updatedAt?: Date }>()
	]);
	const version = `${related}|${count}|${latest?.updatedAt?.getTime() ?? 0}`;
	if (current?.version !== version) {
		const copy = build();
		current = { version, copy };
		copy.catch(() => {
			if (current?.copy === copy) current = null;
		});
	}
	return current!.copy;
}

const list = (parts: Part[]) => `[${parts.map((p) => p.json).join(',')}]`;

/** The JSON answer for an app that has `known`: what it lacks, and what is gone. */
export async function recipeChangesSince(known: OfflineHashes): Promise<string> {
	const copy = await offlineCopy();
	const hashes: OfflineHashes = {};
	const brief: Part[] = [];
	const full: Part[] = [];
	for (const [id, entry] of copy) {
		const had = Object.hasOwn(known, id) ? known[id] : undefined;
		if (had?.[0] !== entry.brief.hash) brief.push(entry.brief);
		if (had?.[1] !== entry.full.hash) full.push(entry.full);
		hashes[id] = [entry.brief.hash, entry.full.hash];
	}
	const removed = Object.keys(known).filter((id) => !copy.has(id));
	return `{"brief":${list(brief)},"full":${list(full)},"removed":${JSON.stringify(removed)},"hashes":${JSON.stringify(hashes)}}`;
}
