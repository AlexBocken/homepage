import { getAllBriefRecipes, getRecipeHashes, saveRecipeChanges } from './db';
import { setFavorites } from './favorites';
import type { RecipeChanges } from './recipeDiff';
import { beginFullSync, completeFullSync } from './fullSync';
import { activeWorker, cacheUrls, CACHE_IMAGES, CACHE_PAGES } from './workerCache';
import { dev } from '$app/env';
import type { BriefRecipeType } from '#types/types.ts';
import { validPrayerSlugs } from '#lib/data/prayerSlugs.ts';
import { fitnessShellPages, fitnessShellData } from './fitnessShells';
import { SLUGS } from '#lib/js/slugs.ts';

// Faith routes, discovered at build time: the [faithLang=faithLang]/**/+page.svelte
// paths, from the faith-routes plugin in vite.config.ts (paths only, no imports).
import faithPagePaths from 'virtual:faith-routes';

// Convert file paths to actual route URLs, one per faith language
// e.g. /src/routes/[faithLang=faithLang]/[prayers=prayersLang]/+page.svelte
//   -> /glaube/gebete, /faith/prayers, /fides/orationes
const FAITH_LANGS = ['de', 'en', 'la'] as const;
const paramMap: Record<string, (typeof SLUGS)['faith' | 'prayers' | 'rosary']> = {
	'[faithLang=faithLang]': SLUGS.faith,
	'[prayers=prayersLang]': SLUGS.prayers,
	'[rosary=rosaryLang]': SLUGS.rosary,
};

function expandFaithRoutes(): string[] {
	const routes: string[] = [];
	for (const filePath of faithPagePaths) {
		// Strip prefix and suffix: /src/routes/[faithLang=faithLang]/angelus/+page.svelte -> [faithLang=faithLang]/angelus
		const route = filePath.replace('/src/routes/', '').replace('/+page.svelte', '');

		// Skip routes with dynamic [prayer] segment — those need explicit slug enumeration
		if (route.includes('[prayer]')) continue;

		// One variant per language, replacing every param segment
		const segments = route.split('/');
		for (const lang of FAITH_LANGS) {
			routes.push('/' + segments.map((seg) => paramMap[seg]?.[lang] ?? seg).join('/'));
		}
	}
	return routes;
}

const faithRoutes = expandFaithRoutes();

// Add individual prayer pages (dynamic [prayer] slug, resolved at build time)
for (const slug of validPrayerSlugs) {
	for (const lang of FAITH_LANGS) {
		faithRoutes.push(`/${SLUGS.faith[lang]}/${SLUGS.prayers[lang]}/${slug}`);
	}
}

/** Installing means downloading the whole app, which takes a while on a slow line. */
const WORKER_TIMEOUT = 3 * 60_000;

export type SyncProgress = {
	phase: 'recipes' | 'pages' | 'images';
	message: string;
	imageProgress?: {
		completed: number;
		total: number;
	};
};

export type SyncResult = {
	success: boolean;
	/** Recipes on the device, also when the rest of the sync failed. */
	recipeCount: number;
	/** 'incomplete': recipes are there, some pages or images are not. */
	error?: string;
};

export type SyncProgressCallback = (progress: SyncProgress) => void;

/** Bring the recipes in IndexedDB up to date; returns whether anything changed. */
export async function syncRecipes(fetchFn: typeof fetch = fetch): Promise<boolean> {
	const known = await getRecipeHashes();
	const askedAt = Date.now();
	const response = await fetchFn('/api/rezepte/offline-db', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ known })
	});
	if (!response.ok) throw new Error(`Failed to fetch recipes: ${response.status}`);
	const changes: RecipeChanges = await response.json();
	await saveRecipeChanges(changes, known, askedAt);
	return changes.brief.length + changes.full.length + changes.removed.length > 0;
}

/** Returns whether they changed. Logged out or unreachable, they stay as they are. */
async function refreshFavorites(): Promise<boolean> {
	try {
		const response = await fetch('/api/rezepte/favorites');
		return response.ok && setFavorites((await response.json()).favorites ?? []);
	} catch {
		return false;
	}
}

/**
 * The cheap part of a sync, for every start of the app: only recipes that
 * changed, their thumbnails, and the favourites. `onRecipes` is told as soon as
 * the recipes are stored, before the images are.
 */
export async function refreshRecipes(onRecipes: (changed: boolean) => void): Promise<{ recipeCount: number }> {
	const [changed, favoritesChanged] = await Promise.all([syncRecipes(), refreshFavorites()]);
	onRecipes(changed || favoritesChanged);
	const recipes = await getAllBriefRecipes('rezepte');
	const worker = changed && (await activeWorker());
	if (worker) await cacheUrls(worker, CACHE_IMAGES, thumbnailUrls(recipes));
	if (changed) await dropOldThumbnails(recipes);
	return { recipeCount: recipes.length };
}

/** Remove thumbnails no recipe uses any more; a new image gets a new name. */
async function dropOldThumbnails(recipes: BriefRecipeType[]): Promise<void> {
	if (typeof caches === 'undefined') return;
	const current = new Set(thumbnailUrls(recipes).map((u) => new URL(u).pathname));
	const cache = await caches.open(CACHE_IMAGES);
	for (const request of await cache.keys()) {
		const { pathname } = new URL(request.url);
		if (pathname.startsWith('/static/rezepte/thumb/') && !current.has(pathname)) await cache.delete(request);
	}
}

/** Delete what a sync stored besides the recipes themselves. */
export async function clearSyncedFiles(): Promise<void> {
	if (typeof caches === 'undefined') return;
	await caches.delete(CACHE_PAGES);
	await dropOldThumbnails([]);
}

/**
 * The full sync: recipes, pages and thumbnails. It only counts as done when all
 * of it is stored; otherwise the next start resumes it.
 */
export async function downloadAllRecipes(
	fetchFn: typeof fetch = fetch,
	onProgress?: SyncProgressCallback
): Promise<SyncResult> {
	let recipeCount = 0;
	try {
		// Phase 1: Download recipe data
		onProgress?.({ phase: 'recipes', message: 'Downloading recipes...' });
		await Promise.all([syncRecipes(fetchFn), refreshFavorites()]);
		const recipes = await getAllBriefRecipes('rezepte');
		recipeCount = recipes.length;
		onProgress?.({ phase: 'recipes', message: `Saved ${recipeCount} recipes` });

		// There is no worker in development, and nothing more to do.
		if (dev) return { success: true, recipeCount };

		// On the very first start the worker is still installing.
		onProgress?.({ phase: 'pages', message: 'Caching pages...' });
		const worker = await activeWorker(WORKER_TIMEOUT);
		if (!worker) return { success: false, recipeCount, error: 'incomplete' };

		// Phase 2: Pages
		const newerThan = beginFullSync();
		const failed = await cacheUrls(worker, CACHE_PAGES, mainPages(), { newerThan });

		// Phase 3: Thumbnails, skipping those already there
		const thumbs = thumbnailUrls(recipes);
		const images = (completed: number) =>
			onProgress?.({
				phase: 'images',
				message: `Caching images (${completed}/${thumbs.length})...`,
				imageProgress: { completed, total: thumbs.length }
			});
		images(0);
		failed.push(...(await cacheUrls(worker, CACHE_IMAGES, thumbs, { onProgress: images })));

		if (failed.length > 0) {
			console.warn(`[PWA] ${failed.length} files missing after the sync`, failed.slice(0, 5));
			return { success: false, recipeCount, error: 'incomplete' };
		}
		await dropOldThumbnails(recipes);
		await completeFullSync();
		return { success: true, recipeCount };
	} catch (error) {
		console.error('Offline sync failed:', error);
		return {
			success: false,
			recipeCount,
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

/** Pages every installed app keeps: recipe shells, the faith section, fitness. */
function mainPages(): string[] {
	// Build list of pages to cache
	const pagesToCache: string[] = [
		// Root page
		'/',
		'/__data.json',
		// Recipe main pages
		'/rezepte',
		'/recipes',
		'/rezepte/offline-shell',
		'/recipes/offline-shell',
		// Recipe list pages
		'/rezepte/category',
		'/rezepte/tag',
		'/rezepte/icon',
		'/rezepte/season',
		'/rezepte/favorites',
		'/recipes/category',
		'/recipes/tag',
		'/recipes/icon',
		'/recipes/season',
		'/recipes/favorites',
		// The other recipe pages either have no server data or read IndexedDB
		'/rezepte/favorites/__data.json',
		'/recipes/favorites/__data.json'
	];

	// Add dynamically discovered faith routes (HTML and __data.json)
	for (const route of faithRoutes) {
		pagesToCache.push(route);
		pagesToCache.push(`${route}/__data.json`);
	}

	// Fitness shells (HTML + __data.json) so workouts/history work offline even
	// if the user never browsed the fitness section online — its per-user data
	// is only reachable while online+authenticated, so fold it into the sync.
	pagesToCache.push(...fitnessShellPages, ...fitnessShellData);

	return pagesToCache;
}

// Absolute origin so dev/preview servers — which don't host /static/rezepte —
// fetch directly from production instead of 404ing on themselves.
const thumbnailUrls = (recipes: BriefRecipeType[]): string[] =>
	recipes.filter((r) => r.images?.length).map((r) => `https://bocken.org/static/rezepte/thumb/${r.images![0].mediapath}`);
