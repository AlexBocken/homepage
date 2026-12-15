/**
 * A full recipe as its page needs it: base recipes filled in, nutrition looked
 * up. Shared by the item endpoint and the offline copy of the collection.
 */
import { getNutritionEntryByFdcId, getBlsEntryByCode } from '#lib/server/nutritionMatcher.ts';
import { resolveReferences } from '#lib/server/recipeReferences.ts';

/** What to `.populate()` for the German page. */
export const POPULATE_DE = [
	{
		path: 'ingredients.baseRecipeRef',
		select: 'short_name name ingredients translations nutritionMappings portions',
		populate: {
			path: 'ingredients.baseRecipeRef',
			select: 'short_name name ingredients translations nutritionMappings portions',
			populate: {
				path: 'ingredients.baseRecipeRef',
				select: 'short_name name ingredients translations nutritionMappings portions'
			}
		}
	},
	{
		path: 'instructions.baseRecipeRef',
		select: 'short_name name instructions translations',
		populate: {
			path: 'instructions.baseRecipeRef',
			select: 'short_name name instructions translations',
			populate: {
				path: 'instructions.baseRecipeRef',
				select: 'short_name name instructions translations'
			}
		}
	}
];

/** What to `.populate()` for the English page. */
export const POPULATE_EN = [
	{
		path: 'translations.en.ingredients.baseRecipeRef',
		select: 'short_name name ingredients instructions translations nutritionMappings portions',
		populate: {
			path: 'ingredients.baseRecipeRef',
			select: 'short_name name ingredients instructions translations nutritionMappings portions',
			populate: {
				path: 'ingredients.baseRecipeRef',
				select: 'short_name name ingredients instructions translations nutritionMappings portions'
			}
		}
	},
	{
		path: 'translations.en.instructions.baseRecipeRef',
		select: 'short_name name ingredients instructions translations nutritionMappings portions',
		populate: {
			path: 'instructions.baseRecipeRef',
			select: 'short_name name ingredients instructions translations nutritionMappings portions',
			populate: {
				path: 'instructions.baseRecipeRef',
				select: 'short_name name ingredients instructions translations nutritionMappings portions'
			}
		}
	}
];

/** Recursively map populated baseRecipeRef to resolvedRecipe field */
function mapBaseRecipeRefs(items: any[]): any[] {
	return items.map((item) => {
		// An id instead of a document: the other language's version, not populated.
		if (item.type === 'reference' && item.baseRecipeRef && typeof item.baseRecipeRef === 'object') {
			const resolvedRecipe = { ...item.baseRecipeRef };
			if (resolvedRecipe.ingredients) {
				resolvedRecipe.ingredients = mapBaseRecipeRefs(resolvedRecipe.ingredients);
			}
			if (resolvedRecipe.instructions) {
				resolvedRecipe.instructions = mapBaseRecipeRefs(resolvedRecipe.instructions);
			}
			return { ...item, resolvedRecipe };
		}
		return item;
	});
}

/** Resolve per100g nutrition data into mappings so client doesn't need the full DB */
function resolveNutritionData(mappings: any[]): any[] {
	if (!mappings || mappings.length === 0) return [];
	return mappings.map((m: any) => {
		if (m.matchMethod === 'none') return m;
		// BLS source: look up by blsCode
		if (m.blsCode && m.source === 'bls') {
			const entry = getBlsEntryByCode(m.blsCode);
			if (entry) return { ...m, per100g: entry.per100g };
		}
		// USDA source: look up by fdcId
		if (m.fdcId) {
			const entry = getNutritionEntryByFdcId(m.fdcId);
			if (entry) return { ...m, per100g: entry.per100g };
		}
		return m;
	});
}

/**
 * Fill in a lean document that was read with one or both of the populate lists.
 * Plain JSON, so ids and dates are strings.
 */
export async function recipeDetail(raw: any): Promise<any> {
	const recipe = JSON.parse(JSON.stringify(raw));
	const en = recipe.translations?.en;
	for (const version of en ? [recipe, en] : [recipe]) {
		if (version.ingredients) version.ingredients = mapBaseRecipeRefs(version.ingredients);
		if (version.instructions) version.instructions = mapBaseRecipeRefs(version.instructions);
	}
	recipe.nutritionMappings = resolveNutritionData(recipe.nutritionMappings || []);
	// Resolve nutrition from referenced recipes (base refs + anchor tags)
	recipe.referencedNutrition = await resolveReferences(raw.ingredients || [], raw.nutritionMappings);
	return recipe;
}
