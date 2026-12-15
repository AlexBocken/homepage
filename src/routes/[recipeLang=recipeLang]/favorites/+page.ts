import type { PageLoad } from "./$types";
import { browser } from '$app/env';
import { isOffline, canUseOfflineData } from '#lib/offline/helpers.ts';
import { getFavorites, setFavorites } from '#lib/offline/favorites.ts';
import { getAllBriefRecipes, isOfflineDataAvailable } from '#lib/offline/db.ts';

export const load: PageLoad = async ({ data, params }) => {
    const isEnglish = params.recipeLang === 'recipes';

    // If we have server data, store the favorite IDs for offline use
    if (data?.favorites && Array.isArray(data.favorites) && data.favorites.length > 0) {
        setFavorites(data.favorites.map((r: any) => r._id));
    }

    // Check if we should use offline data
    const shouldUseOffline = browser && (isOffline() || (data as any)?.isOffline) && canUseOfflineData();

    if (shouldUseOffline) {
        try {
            const hasOfflineData = await isOfflineDataAvailable();
            if (hasOfflineData) {
                const storedFavoriteIds = getFavorites();

                if (storedFavoriteIds.length === 0) {
                    return {
                        ...data,
                        favorites: [],
                        isOffline: true,
                        offlineMessage: isEnglish
                            ? 'Favorites are not available offline. Please sync while online first.'
                            : 'Favoriten sind offline nicht verfügbar. Bitte zuerst online synchronisieren.'
                    };
                }

                const allRecipes = await getAllBriefRecipes(params.recipeLang);
                const favorites = allRecipes
                    // Lists stored by older versions hold slugs
                    .filter(recipe => storedFavoriteIds.includes(recipe._id) || storedFavoriteIds.includes(recipe.short_name))
                    .map(recipe => ({ ...recipe, isFavorite: true }));

                return {
                    ...data,
                    favorites,
                    isOffline: true
                };
            }
        } catch (error) {
            console.error('Failed to load offline favorites:', error);
        }
    }

    // Return server data as-is
    return {
        ...data,
        isOffline: false
    };
};
