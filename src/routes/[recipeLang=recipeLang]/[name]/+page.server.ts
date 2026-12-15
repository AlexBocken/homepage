import { redirect, error } from '@sveltejs/kit';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageServerLoad, Actions } from './$types';
import { stripHtmlTags } from '#lib/js/stripHtmlTags.ts';
import { errorWithVerse } from '#lib/server/errorQuote.ts';
import { relatedRecipeBriefs } from '#lib/server/recipeSimilarityIndex.ts';

export const load: PageServerLoad = async ({ fetch, params, locals, url, setHeaders, depends }) => {
    depends(STORED_RECIPES);
    const isEnglish = params.recipeLang === 'recipes';
    const apiBase = `/api/${params.recipeLang}`;

    // Recipe detail rarely changes — cache 5min in browser, 30min at edge,
    // serve stale up to 24h while revalidating. Logged-in viewers see fresh
    // content because cookies typically bust the shared cache.
    setHeaders({ 'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400' });

    // Read from the in-memory similarity snapshot, so it costs one small query
    // for the cards — started alongside the recipe fetch rather than after it.
    const relatedPromise = relatedRecipeBriefs(params.name, params.recipeLang).catch((e) => {
        console.error('[similarity] related recipes failed:', e);
        return [];
    });
    const res = await fetch(`${apiBase}/items/${params.name}`);

    if (!res.ok) {
        await errorWithVerse(fetch, url.pathname, res.status, 'Recipe not found');
    }

    const item = await res.json();

    // Strip HTML for meta tags (server-side only for SEO)
    const strippedName = stripHtmlTags(item.name);
    const strippedDescription = stripHtmlTags(item.description);

    const session = locals.session ?? await locals.auth();

    return {
        item,
        strippedName,
        strippedDescription,
        lang: isEnglish ? 'en' : 'de',
        recipeLang: params.recipeLang,
        related: await relatedPromise,
        session
    };
};

export const actions: Actions = {
    toggleFavorite: async ({ request, locals, url, fetch }) => {
        const session = locals.session ?? await locals.auth();
        
        if (!session?.user?.nickname) {
            throw error(401, 'Authentication required');
        }
        
        const formData = await request.formData();
        const recipeId = formData.get('recipeId') as string;
        const isFavorite = formData.get('isFavorite') === 'true';
        
        if (!recipeId) {
            throw error(400, 'Recipe ID required');
        }
        
        try {
            // Use the existing API endpoint
            const method = isFavorite ? 'DELETE' : 'POST';
            const response = await fetch(`/api/${url.pathname.split('/')[1]}/favorites`, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ recipeId }),
            });
            
            if (!response.ok) {
                const errorData = await response.text();
                console.error('API error:', response.status, errorData);
                throw error(response.status, `Failed to toggle favorite: ${errorData}`);
            }
            
            // Redirect back to the same page to refresh the state
            throw redirect(303, url.pathname);
        } catch (e) {
            // If it's a redirect, let it through
            if (e && typeof e === 'object' && 'status' in e && e.status === 303) {
                throw e;
            }
            console.error('Favorite toggle error:', e);
            throw error(500, 'Failed to toggle favorite');
        }
    },
    
    swapYeast: async ({ request, url }) => {
        const formData = await request.formData();
        const yeastId = parseInt(formData.get('yeastId') as string);

        // Build new URL
        const newUrl = new URL(url.pathname, url.origin);
        
        // Restore all parameters from the form data (they were submitted as currentParam_*)
        for (const [key, value] of formData.entries()) {
            if (key.startsWith('currentParam_')) {
                const paramName = key.substring('currentParam_'.length);
                newUrl.searchParams.set(paramName, value as string);
            }
        }
        
        // Toggle the yeast flag - if it exists, remove it; if not, add it
        const yeastParam = `y${yeastId}`;
        if (newUrl.searchParams.has(yeastParam)) {
            newUrl.searchParams.delete(yeastParam);
        } else {
            newUrl.searchParams.set(yeastParam, '1');
        }
        
        throw redirect(303, newUrl.toString());
    }
};