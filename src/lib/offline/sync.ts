import { getAllBriefRecipes, getRecipeHashes, saveRecipeChanges } from './db';
import type { RecipeChanges } from './recipeDiff';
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
	recipeCount: number;
	error?: string;
};

export type SyncProgressCallback = (progress: SyncProgress) => void;

/** Bring the recipes in IndexedDB up to date; returns whether anything changed. */
export async function syncRecipes(fetchFn: typeof fetch = fetch): Promise<boolean> {
	const known = await getRecipeHashes();
	const response = await fetchFn('/api/rezepte/offline-db', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ known })
	});
	if (!response.ok) throw new Error(`Failed to fetch recipes: ${response.status}`);
	const changes: RecipeChanges = await response.json();
	await saveRecipeChanges(changes, known);
	return changes.brief.length + changes.full.length + changes.removed.length > 0;
}

/**
 * The cheap part of a sync, for every start of the app: only recipes that
 * changed, and their thumbnails.
 */
export async function refreshRecipes(): Promise<{ recipeCount: number }> {
	const changed = await syncRecipes();
	const recipes = await getAllBriefRecipes('rezepte');
	if (changed) await precacheThumbnails(recipes);
	return { recipeCount: recipes.length };
}

export async function downloadAllRecipes(
	fetchFn: typeof fetch = fetch,
	onProgress?: SyncProgressCallback
): Promise<SyncResult> {
	try {
		// Phase 1: Download recipe data
		onProgress?.({ phase: 'recipes', message: 'Downloading recipes...' });
		await syncRecipes(fetchFn);
		const recipes = await getAllBriefRecipes('rezepte');
		onProgress?.({ phase: 'recipes', message: `Saved ${recipes.length} recipes` });

		// Phase 2: Pre-cache the main pages HTML
		onProgress?.({ phase: 'pages', message: 'Caching pages...' });
		await precacheMainPages(fetchFn);

		// Phase 3: Pre-cache thumbnail images via service worker
		onProgress?.({ phase: 'images', message: 'Caching images...', imageProgress: { completed: 0, total: recipes.length } });

		await precacheThumbnails(recipes, (imgProgress) => {
			onProgress?.({
				phase: 'images',
				message: `Caching images (${imgProgress.completed}/${imgProgress.total})...`,
				imageProgress: {
					completed: imgProgress.completed,
					total: imgProgress.total
				}
			});
		});

		return {
			success: true,
			recipeCount: recipes.length
		};
	} catch (error) {
		console.error('Offline sync failed:', error);
		return {
			success: false,
			recipeCount: 0,
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

async function precacheMainPages(_fetchFn: typeof fetch): Promise<void> {
	// Only attempt if service worker is available and controlling the page.
	// `serviceWorker.ready` would hang forever in environments where no SW is
	// registered (e.g. `vite dev`), so gate on `controller` first.
	if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;

	const registration = await navigator.serviceWorker.ready;
	if (!registration.active) return;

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

	// Send message to service worker to cache all pages
	registration.active.postMessage({
		type: 'CACHE_PAGES',
		urls: pagesToCache
	});
}

type ImageCacheProgress = {
	completed: number;
	total: number;
	done: boolean;
};

type ProgressCallback = (progress: ImageCacheProgress) => void;

async function precacheThumbnails(
	recipes: BriefRecipeType[],
	onProgress?: ProgressCallback
): Promise<void> {
	// Only attempt if service worker is available and controlling the page.
	// `serviceWorker.ready` would hang forever in environments where no SW is
	// registered (e.g. `vite dev`), so gate on `controller` first.
	if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;

	const registration = await navigator.serviceWorker.ready;
	if (!registration.active) return;

	// Collect all thumbnail URLs using mediapath (includes hash for cache busting).
	// Absolute origin so dev/preview servers — which don't host /static/rezepte —
	// fetch directly from production instead of 404ing on themselves.
	const thumbnailUrls: string[] = [];
	for (const recipe of recipes) {
		if (recipe.images && recipe.images.length > 0) {
			const mediapath = recipe.images[0].mediapath;
			thumbnailUrls.push(`https://bocken.org/static/rezepte/thumb/${mediapath}`);
		}
	}

	if (thumbnailUrls.length === 0) return;

	// Generate unique request ID
	const requestId = `img-${Date.now()}-${Math.random().toString(36).slice(2)}`;

	// Create a promise that resolves when caching is complete
	return new Promise((resolve) => {
		function handleMessage(event: MessageEvent) {
			if (event.data?.type === 'CACHE_IMAGES_PROGRESS' && event.data.requestId === requestId) {
				if (onProgress) {
					onProgress({
						completed: event.data.completed,
						total: event.data.total,
						done: event.data.done
					});
				}

				if (event.data.done) {
					navigator.serviceWorker.removeEventListener('message', handleMessage);
					resolve();
				}
			}
		}

		navigator.serviceWorker.addEventListener('message', handleMessage);

		// Send message to service worker to cache these URLs
		registration.active!.postMessage({
			type: 'CACHE_IMAGES',
			urls: thumbnailUrls,
			requestId
		});

		// Timeout fallback in case messages don't arrive
		setTimeout(() => {
			navigator.serviceWorker.removeEventListener('message', handleMessage);
			resolve();
		}, 5 * 60 * 1000); // 5 minute timeout
	});
}
