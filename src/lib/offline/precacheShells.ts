// Shared helper to have the service worker pre-cache a set of page shells
// (HTML + their __data.json siblings) for offline use. Used by section layouts
// (fitness, tasks, cospend) so their pages work offline once visited online.
import { activeWorker, cacheUrls, CACHE_PAGES } from './workerCache';

/**
 * Pre-cache page shells for offline use. `pages` are HTML shell URLs; their
 * `__data.json` siblings (needed for client-side navigation) are derived
 * automatically. Returns the URLs that failed, or null without a service worker.
 */
export async function precacheShells(pages: string[]): Promise<string[] | null> {
	const worker = await activeWorker();
	if (!worker) return null;
	return cacheUrls(worker, CACHE_PAGES, [...pages, ...pages.map((p) => `${p}/__data.json`)]);
}
