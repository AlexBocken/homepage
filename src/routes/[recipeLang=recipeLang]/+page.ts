import { browser } from '$app/env';
import { isOffline, canUseOfflineData, showStoredFirst } from '#lib/offline/helpers.ts';
import { getAllBriefRecipes, getBriefRecipesInSeasonOn, isOfflineDataAvailable } from '#lib/offline/db.ts';
import { rand_array } from '#lib/js/randomize.js';
import { isRecipeInSeason } from '#lib/js/seasonRange.ts';
import { redirect } from '@sveltejs/kit';
import { canonicalParams } from '#lib/js/browseParams.ts';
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

async function loadFromIndexedDB(lang: string) {
	if (!await isOfflineDataAvailable()) return null;
	const [allBrief, seasonRecipes] = await Promise.all([
		getAllBriefRecipes(lang),
		getBriefRecipesInSeasonOn(new Date(), lang)
	]);
	return {
		all_brief: rand_array(allBrief),
		season: rand_array(seasonRecipes),
		heroIndex: Math.random(),
		isOffline: true as const
	};
}

export const load: PageLoad = async ({ params, url, fetch, parent, depends }) => {
	// The rail's script-free form submits one field per input, so it arrives as
	// `?pminneg=-25&pmax=60`. Rewrite it to the spelling the app itself writes before
	// rendering anything, so nobody has to look at that URL or share it.
	const canonical = canonicalParams(url.searchParams);
	if (canonical) {
		const target = canonical.toString();
		redirect(307, target ? `${url.pathname}?${target}` : url.pathname);
	}

	depends(STORED_RECIPES);
	const parentData = await parent();
	const apiBase = `/api/${params.recipeLang}`;
	const canUseOffline = browser && canUseOfflineData();
	const useStored = browser && (isOffline() || parentData.isOffline || (await showStoredFirst()));

	// Skip the network when the device is known offline, or in the installed app,
	// which checks for changes in the background.
	if (canUseOffline && useStored) {
		try {
			const offline = await loadFromIndexedDB(params.recipeLang);
			if (offline) return offline;
		} catch (e) {
			console.error('Failed to load offline data:', e);
		}
	}

	let all_brief: BriefRecipeType[] = [];
	let favorites: string[] = [];
	try {
		const [briefRes, favRes] = await Promise.all([
			fetch(`${apiBase}/items/all_brief`),
			fetch(`${apiBase}/favorites`).catch(() => null)
		]);
		if (briefRes.ok) all_brief = await briefRes.json();
		if (favRes && favRes.ok) {
			const body = await favRes.json();
			favorites = body.favorites ?? [];
		}
	} catch {
		// Network unreachable — IndexedDB fallback below picks up the slack.
	}

	// API failed or returned empty (502, slow cellular, server hiccup) — fall
	// back to IndexedDB so the cached PWA shell stays useful.
	if (canUseOffline && !all_brief.length) {
		try {
			const offline = await loadFromIndexedDB(params.recipeLang);
			if (offline) return offline;
		} catch (e) {
			console.error('Failed to load offline data:', e);
		}
	}

	const marked = addFavoriteStatus(all_brief, favorites);
	const today = new Date();
	const season = marked.filter(
		(r) => r.icon !== '🍽️' && isRecipeInSeason(r as Parameters<typeof isRecipeInSeason>[0], today)
	);

	return {
		all_brief: marked,
		season,
		heroIndex: Math.random(),
		isOffline: false
	};
};
