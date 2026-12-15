/**
 * When the last complete sync was. Kept in the cache it filled rather than in
 * localStorage, so it can't outlive it: opening the site in a normal tab deletes
 * the caches, which the installed app in the same browser shares.
 */
import { CACHE_PAGES } from './workerCache';

const MARK = '/__full-sync';
/** Start of a sync that hasn't completed, so the next one resumes it. */
const STARTED_KEY = 'bocken-sync-started';

export async function lastFullSync(): Promise<number | null> {
	if (typeof caches === 'undefined') return null;
	const mark = await (await caches.open(CACHE_PAGES)).match(MARK);
	return mark ? Number(await mark.text()) || null : null;
}

/** Start or resume a sync: pages stored after the returned time need no refetch. */
export function beginFullSync(): number {
	const started = Number(localStorage.getItem(STARTED_KEY));
	if (started && Date.now() - started < 24 * 60 * 60 * 1000) return started;
	const now = Date.now();
	localStorage.setItem(STARTED_KEY, String(now));
	return now;
}

export async function completeFullSync(): Promise<void> {
	localStorage.removeItem(STARTED_KEY);
	if (typeof caches === 'undefined') return;
	await (await caches.open(CACHE_PAGES)).put(MARK, new Response(String(Date.now())));
}

export async function forgetFullSync(): Promise<void> {
	localStorage.removeItem(STARTED_KEY);
	if (typeof caches !== 'undefined') await (await caches.open(CACHE_PAGES)).delete(MARK);
}
