import { overlayOfflineData } from '#lib/offline/helpers.ts';
import { getAllIcons, getBriefRecipesByIcon } from '#lib/offline/db.ts';
import { rand_array } from '#lib/js/randomize.js';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data, params, depends }) => {
	depends(STORED_RECIPES);
	return overlayOfflineData(data, {
		label: 'data',
		isEmpty: (d) => !d?.season?.length,
		offline: async () => {
			const [recipes, icons] = await Promise.all([
				getBriefRecipesByIcon(params.icon, params.recipeLang),
				getAllIcons(params.recipeLang)
			]);
			return { icon: params.icon, season: rand_array(recipes), icons };
		}
	});
};
