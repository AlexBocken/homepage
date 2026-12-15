import { overlayOfflineData } from '#lib/offline/helpers.ts';
import { getAllBriefRecipes, getBriefRecipesByTag } from '#lib/offline/db.ts';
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
			// past this keyword without a network round trip.
			const [recipes, allRecipes] = await Promise.all([
				getBriefRecipesByTag(params.tag, params.recipeLang),
				getAllBriefRecipes(params.recipeLang)
			]);
			return { tag: params.tag, recipes: rand_array(recipes), allRecipes };
		}
	});
};
