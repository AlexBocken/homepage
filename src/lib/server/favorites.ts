/**
 * Utility functions for handling user favorites on the server side
 */

import type { BriefRecipeType } from '#types/types.ts';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { Session } from '@auth/sveltekit';

type BriefRecipeWithFavorite = BriefRecipeType & { isFavorite: boolean };

export async function getUserFavorites(fetch: typeof globalThis.fetch, locals: App.Locals, recipeLang = 'rezepte'): Promise<string[]> {
    const session = locals.session ?? await locals.auth();

    if (!session?.user?.nickname) {
        return [];
    }

    try {
        const favRes = await fetch(`/api/${recipeLang}/favorites`);
        if (favRes.ok) {
            const favData = await favRes.json();
            return favData.favorites || [];
        }
    } catch (e) {
        // Silently fail if favorites can't be loaded
        console.error('Error loading user favorites:', e);
    }

    return [];
}

export function addFavoriteStatusToRecipes(recipes: BriefRecipeType[], userFavorites: string[]): BriefRecipeWithFavorite[] {
    // Safety check: ensure recipes is an array
    if (!Array.isArray(recipes)) {
        console.error('addFavoriteStatusToRecipes: recipes is not an array:', recipes);
        return [];
    }

    return recipes.map(recipe => ({
        ...recipe,
        isFavorite: userFavorites.some(favId => favId.toString() === recipe._id.toString())
    }));
}

export async function loadRecipesWithFavorites(
    fetch: typeof globalThis.fetch,
    locals: App.Locals,
    recipeLoader: () => Promise<BriefRecipeType[]>,
    recipeLang = 'rezepte'
): Promise<{ recipes: BriefRecipeWithFavorite[], session: Session | null }> {
    const session = locals.session ?? await locals.auth();
    const [recipes, userFavorites] = await Promise.all([
        recipeLoader(),
        getUserFavorites(fetch, locals, recipeLang)
    ]);

    return {
        recipes: addFavoriteStatusToRecipes(recipes, userFavorites),
        session
    };
}

/**
 * Server load for a facet listing (/rezepte/category/X, /rezepte/tag/X): the
 * facet's own recipes plus the whole collection (so the filter rail can widen
 * past the facet), both marked with the user's favourites, and the session.
 *
 * `endpoint` is the path under `/api/<recipeLang>/items/`, e.g. `tag/Suppe`.
 */
export async function loadFacetListing(
    { fetch, locals, params, depends }: { fetch: typeof globalThis.fetch; locals: App.Locals; params: { recipeLang: string }; depends: (dep: `${string}:${string}`) => void },
    endpoint: string
) {
    depends(STORED_RECIPES);
    const apiBase = `/api/${params.recipeLang}`;

    const session = locals.session ?? await locals.auth();
    const [res, allRes, userFavorites] = await Promise.all([
        fetch(`${apiBase}/items/${endpoint}`),
        fetch(`${apiBase}/items/all_brief`),
        getUserFavorites(fetch, locals, params.recipeLang)
    ]);

    const [items, allRecipes] = await Promise.all([res.json(), allRes.json()]);

    return {
        recipes: addFavoriteStatusToRecipes(items, userFavorites),
        allRecipes: addFavoriteStatusToRecipes(allRecipes, userFavorites),
        session
    };
}
