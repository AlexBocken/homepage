import { SLUGS } from '#lib/js/slugs.ts';

/** What the load functions of recipe pages depend on: invalidating it makes the open
 *  page read the recipes again after a check found changes. */
export const STORED_RECIPES = 'recipes:stored';

/** Pages next to `[name]` in the recipe section, which are not recipes. */
export const RECIPE_PAGES = [
	'add', 'admin', 'administration', 'category', 'edit', 'favorites', 'icon', 'offline-shell',
	'pantry', 'search', 'season', 'tag', 'tips-and-tricks', 'to-try'
];

const SECTION = `/(?:${SLUGS.recipes.de}|${SLUGS.recipes.en})`;
const FACET = new RegExp(`^${SECTION}/(?:(?:category|tag|icon)/[^/]+|season)/__data\\.json$`);
const RECIPE = new RegExp(`^${SECTION}/([^/]+)/__data\\.json$`);

/**
 * Is this the server data of a page whose `load` can read the same thing from
 * IndexedDB? The service worker doesn't cache these: a recipe is in dozens of
 * them, and every copy would have to be refreshed when it changes.
 */
export function isStoredRecipeData(pathname: string): boolean {
	if (FACET.test(pathname)) return true;
	const name = RECIPE.exec(pathname)?.[1];
	return name !== undefined && !RECIPE_PAGES.includes(name);
}

/**
 * What the service worker answers for such a page when the recipes on the device
 * are to be used, because they are current or the server can't be reached: no
 * data, only the word that there is none. `nodes` are the root layout, the recipe
 * layout (neither has server data) and the page. `url` makes SvelteKit ask
 * again on the next navigation instead of keeping this answer.
 */
export const OFFLINE_RECIPE_DATA = JSON.stringify({
	type: 'data',
	nodes: [null, null, { type: 'data', data: [{ isOffline: 1 }, true], uses: { url: 1 } }]
});

const WRITES = new RegExp(`^(?:/api)?${SECTION}/`);
const NOT_RECIPES = new RegExp(`^/api${SECTION}/(?:favorites|offline-db|search)(?:/|$)|^${SECTION}/(?:to-try|pantry)(?:/|$)`);

/**
 * May this request change a recipe? Then the copy on the device is out of date
 * until the next check. Better one check too many than an old recipe shown right
 * after saving a new one, so anything not known to be harmless counts.
 */
export function mayChangeRecipes(method: string, pathname: string, search: string): boolean {
	if (method === 'GET' || method === 'HEAD') return false;
	if (!WRITES.test(pathname) || NOT_RECIPES.test(pathname)) return false;
	return !/^\?\/(?:toggleFavorite|swapYeast)\b/.test(search);
}
