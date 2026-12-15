import { overlayOfflineData } from '#lib/offline/helpers.ts';
import { getBriefRecipesInSeasonOn } from '#lib/offline/db.ts';
import { rand_array } from '#lib/js/randomize.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data, params }) => {
    return overlayOfflineData(data, {
        label: 'season data',
        isEmpty: (d) => !d?.season?.length,
        offline: async () => ({ season: rand_array(await getBriefRecipesInSeasonOn(new Date(), params.recipeLang)) })
    });
};
