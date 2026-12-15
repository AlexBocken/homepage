import { overlayOfflineData } from '#lib/offline/helpers.ts';
import { getBriefRecipesInSeasonOn } from '#lib/offline/db.ts';
import { rand_array } from '#lib/js/randomize.js';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data, params, depends }) => {
    depends(STORED_RECIPES);
    return overlayOfflineData(data, {
        label: 'season data',
        isEmpty: (d) => !d?.season?.length,
        offline: async () => ({ season: rand_array(await getBriefRecipesInSeasonOn(new Date(), params.recipeLang)) })
    });
};
