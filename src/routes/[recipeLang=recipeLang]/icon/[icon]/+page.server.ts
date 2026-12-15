import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageServerLoad } from "./$types";
import { getUserFavorites, addFavoriteStatusToRecipes } from "#lib/server/favorites.ts";

export const load: PageServerLoad = async ({ fetch, locals, params, depends }) => {
    depends(STORED_RECIPES);
    const apiBase = `/api/${params.recipeLang}`;

    const session = locals.session ?? await locals.auth();
    const [item_season, icons, userFavorites] = await Promise.all([
        fetch(`${apiBase}/items/icon/` + params.icon).then(r => r.json()),
        fetch(`${apiBase}/items/icon`).then(r => r.json()),
        getUserFavorites(fetch, locals, params.recipeLang)
    ]);

    return {
        icons: icons,
        icon: params.icon,
        season: addFavoriteStatusToRecipes(item_season, userFavorites),
        session
    };
};