import { browser } from '$app/env';
import { isOffline, canUseOfflineData, showStoredFirst } from '#lib/offline/helpers.ts';
import { getBriefRecipesOverlappingMonth, isOfflineDataAvailable } from '#lib/offline/db.ts';
import { rand_array } from '#lib/js/randomize.js';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import type { PageLoad } from './$types';
import type { BriefRecipeType } from '#types/types.ts';

function addFavoriteStatus<T extends { _id: unknown }>(
	recipes: T[],
	favorites: string[]
): Array<T & { isFavorite: boolean }> {
	if (!Array.isArray(recipes)) return [];
	return recipes.map((r) => ({
		...r,
		isFavorite: favorites.some((id) => id.toString() === (r._id as { toString(): string }).toString())
	}));
}

async function loadFromIndexedDB(month: number, lang: string) {
	if (!await isOfflineDataAvailable()) return null;
	const recipes = await getBriefRecipesOverlappingMonth(month, lang);
	return {
		month,
		season: rand_array(recipes),
		isOffline: true as const
	};
}

export const load: PageLoad = async ({ params, fetch, parent, depends }) => {
	depends(STORED_RECIPES);
	const parentData = await parent();
	const month = parseInt(params.month, 10);
	const apiBase = `/api/${params.recipeLang}`;
	const canUseOffline = browser && canUseOfflineData();
	const useStored = browser && (isOffline() || parentData.isOffline || (await showStoredFirst()));

	// Skip the network when the device is known offline, or in the installed app,
	// which checks for changes in the background.
	if (canUseOffline && useStored) {
		try {
			const offline = await loadFromIndexedDB(month, params.recipeLang);
			if (offline) return offline;
		} catch (e) {
			console.error('Failed to load offline season data:', e);
		}
	}

	let item_season: BriefRecipeType[] = [];
	let favorites: string[] = [];
	try {
		const [seasonRes, favRes] = await Promise.all([
			fetch(`${apiBase}/items/in_season/${month}`),
			fetch(`${apiBase}/favorites`).catch(() => null)
		]);
		if (seasonRes.ok) item_season = await seasonRes.json();
		if (favRes && favRes.ok) {
			const body = await favRes.json();
			favorites = body.favorites ?? [];
		}
	} catch {
		// Network unreachable — IndexedDB fallback below picks up the slack.
	}

	// API failed or returned empty (502, slow cellular, server hiccup) — fall
	// back to IndexedDB so the cached PWA shell stays useful.
	if (canUseOffline && !item_season.length) {
		try {
			const offline = await loadFromIndexedDB(month, params.recipeLang);
			if (offline) return offline;
		} catch (e) {
			console.error('Failed to load offline season data:', e);
		}
	}

	return {
		month,
		season: addFavoriteStatus(item_season, favorites),
		isOffline: false
	};
};
