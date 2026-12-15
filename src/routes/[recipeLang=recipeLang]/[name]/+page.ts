import { browser } from '$app/env';
import { generateRecipeJsonLd } from '#lib/js/recipeJsonLd.ts';
import { generateBreadcrumbJsonLd } from '#lib/js/breadcrumbJsonLd.ts';
import { m as recipesM } from '#lib/js/recipesI18n.ts';
import { isOffline, canUseOfflineData } from '#lib/offline/helpers.ts';
import { getFullRecipe, isOfflineDataAvailable } from '#lib/offline/db.ts';
import { getFavorites } from '#lib/offline/favorites.ts';
import { stripHtmlTags } from '#lib/js/stripHtmlTags.ts';
import { error } from '@sveltejs/kit';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, params, url, data, depends }) => {
    depends(STORED_RECIPES);
    const isEnglish = params.recipeLang === 'recipes';

    // Check if we need to load from IndexedDB (offline mode)
    // Only check on the client side
    let item: any;
    let isOfflineMode = false;

    // On the client, check if we need to load from IndexedDB
    const shouldUseOfflineData = browser && (isOffline() || (data as any)?.isOffline || !data?.item) && canUseOfflineData();

    if (shouldUseOfflineData) {
        try {
            const hasOfflineData = await isOfflineDataAvailable();
            if (hasOfflineData) {
                // Same shape as the API's answer, so everything below applies to both
                item = await getFullRecipe(params.name, params.recipeLang);
                if (item) {
                    isOfflineMode = true;
                }
            }
        } catch (e) {
            console.error('Failed to load offline recipe:', e);
        }
    }

    // Use server data if not offline or offline load failed
    if (!item && data?.item) {
        item = { ...data.item };
    }

    // The service worker said to use the device's copy, but this recipe isn't in
    // it: too new, or there is no server to ask.
    if (!item) {
        const res = await fetch(`/api/${params.recipeLang}/items/${params.name}`).catch(() => null);
        if (res?.status === 404) error(404, 'Recipe not found');
        if (!res?.ok) error(503, 'Recipe not available offline');
        item = await res.json();
        isOfflineMode = true;
    }

    // Check if this recipe is favorited by the user
    let isFavorite = false;
    if (isOfflineMode) isFavorite = getFavorites().includes(item._id);
    else try {
        const favRes = await fetch(`/api/${params.recipeLang}/favorites/check/${params.name}`);
        if (favRes.ok) {
            const favData = await favRes.json();
            isFavorite = favData.isFavorite;
        }
    } catch (e) {
        // Silently fail if not authenticated or other error
    }
    
    // Get multiplier from URL parameters
    const multiplier = parseFloat(url.searchParams.get('multiplier') || '1');
    
    // Handle yeast swapping from URL parameters based on toggle flags
    // Look for parameters like y0=1, y1=1 (yeast #0 and #1 are toggled)
    if (item.ingredients) {
        let yeastCounter = 0;
        
        // Iterate through all ingredients to find yeast and apply conversions
        for (let listIndex = 0; listIndex < item.ingredients.length; listIndex++) {
            const list = item.ingredients[listIndex];
            if (list.list) {
                for (let ingredientIndex = 0; ingredientIndex < list.list.length; ingredientIndex++) {
                    const ingredient = list.list[ingredientIndex];
                    
                    // Check if this is a yeast ingredient (both German and English names, case-insensitive)
                    const nameLower = ingredient.name.toLowerCase();
                    const isFreshYeast = nameLower === "frischhefe" || nameLower === "fresh yeast";
                    const isDryYeast = nameLower === "trockenhefe" || nameLower === "dry yeast";

                    if (isFreshYeast || isDryYeast) {
                        // Check if this yeast should be toggled
                        const yeastParam = `y${yeastCounter}`;
                        const isToggled = url.searchParams.has(yeastParam);

                        if (isToggled) {
                            // Perform yeast conversion from original recipe data
                            const originalName = ingredient.name;
                            const originalAmount = parseFloat(ingredient.amount);
                            const originalUnit = ingredient.unit;

                            let newName: string, newAmount: string, newUnit: string;

                            if (isFreshYeast) {
                                // Convert fresh yeast to dry yeast
                                newName = isEnglish ? "Dry yeast" : "Trockenhefe";
                                
                                if (originalUnit === "Prise") {
                                    // "1 Prise Frischhefe" → "1 Prise Trockenhefe"
                                    newAmount = ingredient.amount;
                                    newUnit = "Prise";
                                } else if (originalUnit === "g" && originalAmount === 1) {
                                    // "1 g Frischhefe" → "1 Prise Trockenhefe"
                                    newAmount = "1";
                                    newUnit = "Prise";
                                } else {
                                    // Normal conversion: "9 g Frischhefe" → "3 g Trockenhefe" (divide by 3)
                                    newAmount = (originalAmount / 3).toString();
                                    newUnit = "g";
                                }
                            } else if (isDryYeast) {
                                // Convert dry yeast to fresh yeast
                                newName = isEnglish ? "Fresh yeast" : "Frischhefe";
                                
                                if (originalUnit === "Prise") {
                                    // "1 Prise Trockenhefe" → "1 g Frischhefe"
                                    newAmount = "1";
                                    newUnit = "g";
                                } else {
                                    // Normal conversion: "1 g Trockenhefe" → "3 g Frischhefe" (multiply by 3)
                                    newAmount = (originalAmount * 3).toString();
                                    newUnit = "g";
                                }
                            } else {
                                // Fallback
                                newName = originalName;
                                newAmount = ingredient.amount;
                                newUnit = originalUnit;
                            }
                            
                            // Apply the conversion
                            item.ingredients[listIndex].list[ingredientIndex] = {
                                ...item.ingredients[listIndex].list[ingredientIndex],
                                name: newName,
                                amount: newAmount,
                                unit: newUnit
                            };
                        }
                        
                        yeastCounter++;
                    }
                }
            }
        }
    }
    
    // Generate JSON-LD server-side
    const recipeJsonLd = generateRecipeJsonLd(item, undefined, isEnglish ? 'en' : 'de');
    const tRecipes = recipesM[isEnglish ? 'en' : 'de'];
    const breadcrumbJsonLd = generateBreadcrumbJsonLd([
        { name: 'Bocken', path: '/' },
        { name: tRecipes.all_recipes, path: `/${params.recipeLang}` },
        ...(item.category ? [{ name: item.category, path: `/${params.recipeLang}/category/${item.category}` }] : []),
        { name: stripHtmlTags(item.name || ''), path: `/${params.recipeLang}/${item.short_name}` },
    ]);

    // For German page: check if English translation exists
    // For English page: germanShortName is already in item (from API)
    const hasEnglishTranslation = !isEnglish && !!(item.translations?.en?.short_name);
    const englishShortName = !isEnglish ? (item.translations?.en?.short_name || '') : '';
    const germanShortName = isEnglish ? (item.germanShortName || '') : item.short_name;

    // Destructure to exclude item (already spread below)
    const { item: _, ...serverData } = data || {};

    // For offline mode, generate stripped versions locally
    const strippedName = isOfflineMode ? stripHtmlTags(item.name) : (serverData as any)?.strippedName;
    const strippedDescription = isOfflineMode ? stripHtmlTags(item.description) : (serverData as any)?.strippedDescription;

    return {
        ...serverData,  // Include server load data (strippedName, strippedDescription)
        ...item,
        isFavorite,
        multiplier,
        recipeJsonLd,
        breadcrumbJsonLd,
        hasEnglishTranslation,
        englishShortName,
        germanShortName,
        strippedName,
        strippedDescription,
        isOffline: isOfflineMode,
    };
};
