import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from "./$types";
import { loadWithOfflineFallback } from '#lib/offline/helpers.ts';
import { getAllIcons } from '#lib/offline/db.ts';

export const load: PageLoad = async ({ fetch, params, depends }) => {
    depends(STORED_RECIPES);
    return loadWithOfflineFallback({
        label: 'icons',
        offline: async () => ({ icons: await getAllIcons(params.recipeLang), isOffline: true }),
        online: async () => {
            const res = await fetch(`/api/${params.recipeLang}/items/icon`);
            const icons = await res.json();
            return { icons, isOffline: false };
        }
    });
};
