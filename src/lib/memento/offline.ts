/**
 * Memento offline (read-only), per device and opt-in: it's private data on
 * the device. When on, every online visit (at most hourly) asks the service
 * worker to cache the main lists, every person / company / project / event
 * page's data and the photo thumbnails. Offline, the service worker serves
 * them; search runs on the cached index as usual.
 */
import { precacheShells } from '#lib/offline/precacheShells.ts';
import { activeWorker, cacheUrls, CACHE_IMAGES, CACHE_PAGES } from '#lib/offline/workerCache.ts';
import { contactName, photoUrl, type MementoIndex } from './types';
import { slugParam } from './slug';

const KEY_ON = 'memento-offline';
/** The service worker caches Memento only while this cache exists (see service-worker.ts). */
const SW_FLAG = 'memento-offline-v1';
const KEY_AT = 'memento-offline-at';
const HOUR = 3_600_000;

const LISTS = ['/memento', '/memento/upcoming', '/memento/projects', '/memento/companies', '/memento/events', '/memento/new'];

function store(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

export const offlineEnabled = () => store()?.getItem(KEY_ON) === '1';
export const lastOfflineSync = (): number | null => Number(store()?.getItem(KEY_AT)) || null;

export async function setOfflineEnabled(on: boolean): Promise<void> {
	try {
		if (on) store()?.setItem(KEY_ON, '1');
		else {
			store()?.removeItem(KEY_ON);
			store()?.removeItem(KEY_AT);
		}
	} catch {
		// storage blocked: offline just stays off
	}
	if (typeof caches === 'undefined') return;
	if (on) await caches.open(SW_FLAG);
	else await caches.delete(SW_FLAG);
}

/** Everything to cache for one user's Memento. */
export function offlineUrls(idx: MementoIndex): { data: string[]; images: string[] } {
	const data = [
		...idx.contacts.map((c) => `/memento/c/${slugParam(c._id, contactName(c))}/__data.json`),
		...idx.companies.map((c) => `/memento/companies/${slugParam(c._id, c.name)}/__data.json`),
		...(idx.projects ?? []).map((p) => `/memento/projects/${slugParam(p._id, p.name)}/__data.json`),
		...idx.events.map((e) => `/memento/events/${e._id}/__data.json`)
	];
	const files = new Set<string>();
	for (const c of idx.contacts) for (const p of c.photos) files.add(photoUrl(p.file, true));
	for (const co of idx.companies) for (const f of [co.icon, co.iconDark, co.image]) if (f) files.add(photoUrl(f, true));
	for (const co of idx.companies) for (const f of [co.icon, co.iconDark]) if (f) files.add(photoUrl(f));
	for (const e of idx.events) for (const p of e.photos ?? []) files.add(photoUrl(p.file, true));
	return { data, images: [...files] };
}

/** Refresh the offline copy now. Returns how much is stored, null without a service worker; throws if part of it failed. */
export async function syncOffline(): Promise<{ people: number; images: number } | null> {
	const worker = await activeWorker();
	if (!worker) return null;
	const res = await fetch('/api/memento/index', { credentials: 'same-origin' });
	if (!res.ok) return null;
	const idx = (await res.json()) as MementoIndex;
	const { data, images } = offlineUrls(idx);
	const failed = [
		...((await precacheShells(LISTS, 0)) ?? []),
		...(await cacheUrls(worker, CACHE_PAGES, data)),
		...(await cacheUrls(worker, CACHE_IMAGES, images))
	];
	if (failed.length > 0) throw new Error(`${failed.length} files could not be stored`);
	store()?.setItem(KEY_AT, String(Date.now()));
	return { people: idx.contacts.length, images: images.length };
}

/** On a Memento page while online: refresh if it's on and the copy is over an hour old. */
export async function maybeSyncOffline(): Promise<void> {
	if (!offlineEnabled() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
	// The caches may have been deleted from a normal tab, and this switch with them.
	const intact = typeof caches === 'undefined' || (await caches.has(SW_FLAG));
	if (!intact) await caches.open(SW_FLAG);
	const at = lastOfflineSync();
	if (intact && at && Date.now() - at < HOUR) return;
	await syncOffline().catch(() => {});
}

/** Remove every cached Memento page, data file and photo from this device. */
export async function clearOffline(): Promise<number> {
	await setOfflineEnabled(false);
	if (typeof caches === 'undefined') return 0;
	let removed = 0;
	for (const name of await caches.keys()) {
		const cache = await caches.open(name);
		for (const req of await cache.keys()) {
			const path = new URL(req.url, location.origin).pathname;
			if (path === '/memento' || path.startsWith('/memento/') || path.startsWith('/api/memento/')) {
				await cache.delete(req);
				removed++;
			}
		}
	}
	return removed;
}
