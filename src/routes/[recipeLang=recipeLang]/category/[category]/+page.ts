import { overlayOfflineData } from '#lib/offline/helpers.ts';
import { getAllBriefRecipes, getBriefRecipesByCategory } from '#lib/offline/db.ts';
import { rand_array } from '#lib/js/randomize.js';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data, params, depends }) => {
	depends(STORED_RECIPES);
	return overlayOfflineData(data, {
		label: 'data',
		isEmpty: (d) => !d?.recipes?.length,
		offline: async () => {
			// The whole collection too, so the filter rail can be widened
			// past this category without a network round trip.
			const [recipes, allRecipes] = await Promise.all([
				getBriefRecipesByCategory(params.category, params.recipeLang),
				getAllBriefRecipes(params.recipeLang)
			]);
			return { category: params.category, recipes: rand_array(recipes), allRecipes };
		}
	});
};
