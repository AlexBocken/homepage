import { SLUGS } from '#lib/js/slugs.ts';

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
 * What the service worker answers for such a page when the server can't: no
 * data, only the word that it is offline. `nodes` are the root layout, the recipe
 * layout (neither has server data) and the page. `url` makes SvelteKit ask
 * again on the next navigation instead of keeping this answer.
 */
export const OFFLINE_RECIPE_DATA = JSON.stringify({
	type: 'data',
	nodes: [null, null, { type: 'data', data: [{ isOffline: 1 }, true], uses: { url: 1 } }]
});
