import type { BriefRecipeType, RecipeModelType } from '#types/types.ts';
import { recipeMacros } from '#lib/js/recipeMacros.ts';

/**
 * Check whether a recipeLang param refers to the English version.
 */
export function isEnglish(recipeLang: string): boolean {
	return recipeLang === 'recipes';
}

/**
 * Build a MongoDB query filter and field selection for brief recipe lists,
 * handling German (root fields) vs English (translations.en.*) transparently.
 */
export function briefQueryConfig(recipeLang: string) {
	const en = isEnglish(recipeLang);
	return {
		/** Extra filter to merge into every query (approval check for English) */
		approvalFilter: en ? { 'translations.en.translationStatus': 'approved' } : {},
		/** Field path prefix for translated fields (category, tags, name, etc.) */
		prefix: en ? 'translations.en.' : '',
		/** Projection for brief list queries */
		projection: en
			? '_id translations.en short_name images seasonRanges icon cachedPer100g cachedTotalGrams portions'
			: 'name short_name images tags category icon description seasonRanges cachedPer100g cachedTotalGrams portions',
	};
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
