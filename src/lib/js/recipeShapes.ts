/**
 * A recipe document in the shape a page in one language reads. Used by the API
 * and, on the copy in IndexedDB, by the offline pages, so both show the same.
 */
import type { BriefRecipeType, RecipeModelType } from '#types/types.ts';
import { recipeMacros } from '#lib/js/recipeMacros.ts';

/**
 * Check whether a recipeLang param refers to the English version.
 */
export function isEnglish(recipeLang: string): boolean {
	return recipeLang === 'recipes';
}

/**
 * The macro facet a listing filters on, from the recipe's cached nutrition.
 * Cheap enough to derive per request; the expensive part (summing ingredient
 * mappings) is what `cachedPer100g` already holds.
 */
function briefMacros(recipe: RecipeModelType, recipeLang: string) {
	const portions = isEnglish(recipeLang)
		? recipe.translations?.en?.portions || recipe.portions
		: recipe.portions;
	return recipeMacros(recipe.cachedPer100g, recipe.cachedTotalGrams, portions);
}

/**
 * Map a raw DB recipe document to the brief format used by the frontend.
 * For English, extracts from translations.en and adds germanShortName.
 * For German, passes through root-level fields.
 */
export function toBrief(recipe: RecipeModelType, recipeLang: string): BriefRecipeType {
	if (isEnglish(recipeLang)) {
		const en = recipe.translations?.en;
		return {
			_id: recipe._id,
			name: en?.name ?? '',
			short_name: en?.short_name ?? '',
			images: recipe.images?.[0]
				? [{ alt: recipe.images[0].alt, mediapath: recipe.images[0].mediapath, blur: recipe.images[0].blur }]
				: [],
			tags: en?.tags || [],
			category: en?.category ?? '',
			icon: recipe.icon,
			description: en?.description,
			seasonRanges: recipe.seasonRanges || [],
			germanShortName: recipe.short_name,
			macros: briefMacros(recipe, recipeLang),
		} as unknown as BriefRecipeType;
	}
	// The German branch spreads the document, so the raw nutrition cache has to
	// be dropped explicitly — it is a full micronutrient table per recipe and
	// would multiply the size of a listing payload for no gain.
	const { cachedPer100g, cachedTotalGrams, ...rest } = recipe as RecipeModelType & {
		cachedPer100g?: unknown;
		cachedTotalGrams?: number;
	};
	return {
		...rest,
		images: recipe.images?.[0]
			? [{ alt: recipe.images[0].alt, mediapath: recipe.images[0].mediapath, blur: recipe.images[0].blur }]
			: [],
		macros: briefMacros(recipe, recipeLang),
	} as unknown as BriefRecipeType;
}

/**
 * The English version of a full recipe: the translation, with what doesn't
 * depend on the language (and what wasn't translated) from the German original.
 * Null without a translation.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean document with resolved references
export function toEnglishRecipe(raw: any): Record<string, unknown> | null {
	const t = raw.translations?.en;
	if (!t) return null;
	const images = Array.isArray(raw.images) ? raw.images : raw.images ? [raw.images] : [];
	return {
		_id: raw._id,
		short_name: t.short_name,
		name: t.name,
		description: t.description,
		preamble: t.preamble || '',
		addendum: t.addendum || '',
		note: t.note || '',
		category: t.category,
		tags: t.tags || [],
		ingredients: t.ingredients || [],
		instructions: t.instructions || [],
		// English alt/caption with the original image paths
		images: images.map((img: { mediapath: string; alt?: string; caption?: string; blur?: string }, i: number) => ({
			mediapath: img.mediapath,
			alt: t.images?.[i]?.alt || img.alt || '',
			caption: t.images?.[i]?.caption || img.caption || '',
			blur: img.blur || ''
		})),
		icon: raw.icon || '',
		dateCreated: raw.dateCreated,
		dateModified: raw.dateModified,
		seasonRanges: raw.seasonRanges || [],
		baking: t.baking || raw.baking || { temperature: '', length: '', mode: '' },
		preparation: t.preparation || raw.preparation || '',
		fermentation: t.fermentation || raw.fermentation || { bulk: '', final: '' },
		portions: t.portions || raw.portions || '',
		cooking: t.cooking || raw.cooking || '',
		total_time: t.total_time || raw.total_time || '',
		translationStatus: t.translationStatus,
		germanShortName: raw.short_name,
		nutritionMappings: raw.nutritionMappings || [],
		// Language-independent, and the denominator of every per-100 g figure the
		// page works out for itself — leaving it off made the English page log a
		// portion of the raw ingredient sum instead of one of the finished dish.
		finalWeight: raw.finalWeight,
		referencedNutrition: raw.referencedNutrition
	};
}
