import { isEnglish } from '#lib/js/recipeShapes.ts';

export { isEnglish, toBrief } from '#lib/js/recipeShapes.ts';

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
