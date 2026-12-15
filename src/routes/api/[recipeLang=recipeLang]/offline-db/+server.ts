import { type RequestHandler } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { briefQueryConfig, toBrief } from '#lib/server/recipeHelpers.ts';
import { POPULATE_DE, POPULATE_EN, recipeDetail } from '#lib/server/recipeDetail.ts';
import { relatedRecipeIds } from '#lib/server/recipeSimilarityIndex.ts';
import type { RecipeModelType } from '#types/types.ts';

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

/** The whole collection, for the copy the installed app keeps in IndexedDB. */
export const GET: RequestHandler = async () => {
	await dbConnect();

	let fullQuery: any = Recipe.find({});
	for (const p of [...POPULATE_DE, ...POPULATE_EN]) fullQuery = fullQuery.populate(p);
	const [briefs, fulls] = await Promise.all([
		Recipe.find({}, `${briefQueryConfig('rezepte').projection} translations dateModified`).lean<RecipeModelType[]>(),
		fullQuery.lean()
	]);

	const brief = await Promise.all(briefs.map(offlineBrief));
	const full = [];
	for (const doc of fulls) {
		// The nutrition cache is for the listings' macros, which `brief` has.
		const { cachedPer100g: _p, cachedTotalGrams: _g, ...recipe } = await recipeDetail(doc);
		full.push(dropRepeatedRefs(recipe));
	}

	return Response.json({ brief, full, syncedAt: new Date().toISOString() });
};
