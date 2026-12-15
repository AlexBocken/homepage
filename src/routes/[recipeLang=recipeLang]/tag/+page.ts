import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from "./$types";
import { loadWithOfflineFallback } from '#lib/offline/helpers.ts';
import { getAllTags } from '#lib/offline/db.ts';

export const load: PageLoad = async ({ fetch, params, depends }) => {
    depends(STORED_RECIPES);
    return loadWithOfflineFallback({
        label: 'tags',
        offline: async () => ({ tags: await getAllTags(params.recipeLang), isOffline: true }),
        online: async () => {
            const res = await fetch(`/api/${params.recipeLang}/items/tag`);
            const tags = await res.json();
            return { tags, isOffline: false };
        }
    });
};
