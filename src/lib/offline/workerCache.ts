/**
 * Having the service worker cache things, and knowing whether it did. Pages can't
 * store into its caches themselves without duplicating its rules (no redirects
 * followed, see PRECACHE_FETCH there).
 */
import { dev } from '$app/env';

export const CACHE_PAGES = 'cache-pages-v1';
export const CACHE_IMAGES = 'cache-images-v1';

/** What a page asks of the worker. Answered on the message's port with `CacheAnswer`. */
export type CacheRequest = {
	type: 'CACHE_URLS';
	cache: typeof CACHE_PAGES | typeof CACHE_IMAGES;
	urls: string[];
	/** Skip what was stored after this time (ms). */
	newerThan?: number;
};
/** The URLs that could not be fetched or stored. A redirect to the login or a 404 is not a failure. */
export type CacheAnswer = { failed: string[] };

const BATCH = 10;
const BATCH_TIMEOUT = 60_000;
const RETRY_DELAY = 2_000;

/** Register the worker. Only for the installed app; see the root layout. */
export function registerWorker(): void {
	// SvelteKit 3 bundles the service worker as an ES module.
	if (!dev && 'serviceWorker' in navigator) {
		navigator.serviceWorker.register('/service-worker.js', { type: 'module' });
	}
}

/**
 * The active worker, waiting for one that is still installing. Null where there
 * is none, as in development.
 */
export async function activeWorker(timeout = 3_000): Promise<ServiceWorker | null> {
	if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
	if (navigator.serviceWorker.controller) return navigator.serviceWorker.controller;
	if (dev) return null;
	const registration = await Promise.race([
		navigator.serviceWorker.ready,
		new Promise<null>((resolve) => setTimeout(() => resolve(null), timeout))
	]);
	return registration?.active ?? null;
}

function send(worker: ServiceWorker, request: CacheRequest): Promise<string[]> {
	return new Promise((resolve) => {
		const { port1, port2 } = new MessageChannel();
		const finish = (failed: string[]) => {
			clearTimeout(timer);
			port1.close();
			resolve(failed);
		};
		const timer = setTimeout(() => finish(request.urls), BATCH_TIMEOUT);
		port1.onmessage = (event: MessageEvent<CacheAnswer>) => finish(event.data.failed);
		worker.postMessage(request, [port2]);
	});
}

/**
 * Cache `urls`, in batches short enough that the browser doesn't stop the worker
 * in the middle, and try once more what failed. Returns what still did.
 */
export async function cacheUrls(
	worker: ServiceWorker,
	cache: CacheRequest['cache'],
	urls: string[],
	{ newerThan, onProgress }: { newerThan?: number; onProgress?: (completed: number) => void } = {}
): Promise<string[]> {
	const run = async (list: string[], progress?: (completed: number) => void) => {
		const failed: string[] = [];
		for (let i = 0; i < list.length; i += BATCH) {
			const batch = list.slice(i, i + BATCH);
			failed.push(...(await send(worker, { type: 'CACHE_URLS', cache, urls: batch, newerThan })));
			progress?.(Math.min(i + BATCH, list.length));
			// Everything failing means no connection: don't go through the whole list.
			if (failed.length === i + batch.length && failed.length >= 2 * BATCH) return [...failed, ...list.slice(i + BATCH)];
		}
		return failed;
	};
	const failed = await run(urls, onProgress);
	if (failed.length === 0) return failed;
	await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
	return run(failed);
}
