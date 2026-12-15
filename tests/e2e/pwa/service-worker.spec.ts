import type { Page } from '@playwright/test';
import {
	asInstalledApp, buildCaches, cacheEntries, cacheNames, expect, fetchInPage, goOffline, hydrated,
	openWithWorker, test, type AppServer
} from '../helpers/pwa';

// The service worker only exists in a production build and is only registered in
// the installed app, so nothing else in the suite touches it. Every test has a
// server of its own and stops it for real to go offline.

const ASSETS = 'cache-assets-v1';
const PAGES = 'cache-pages-v1';
const IMAGES = 'cache-images-v1';
const paths = (entries: string[] | null) => (entries ?? []).map((e) => e.split('?')[0]);

test.setTimeout(120_000);

for (const kind of ['ios', 'standalone', 'tauri'] as const) {
	test(`installing (${kind}) caches the short static list and no media`, async ({ page }) => {
		await asInstalledApp(page, kind);
		await openWithWorker(page);

		const cached = paths(await cacheEntries(page, ASSETS));
		expect(cached).toEqual(expect.arrayContaining(['/favicon.svg', '/manifest.json', '/fonts/crosses.woff2']));
		for (const mystery of ['joyful', 'luminous', 'sorrowful', 'glorious']) {
			expect(cached.filter((p) => p.startsWith(`/glaube/${mystery}/`))).toHaveLength(5);
		}
		expect(cached.filter((p) => p.startsWith('/fitness/') || p.startsWith('/glaube/fathers/'))).toEqual([]);
		expect(cached.length).toBeLessThan(60);
	});
}

test('a normal browser tab gets no worker, and loses one it had', async ({ page, context }) => {
	const app = await context.newPage();
	await asInstalledApp(app);
	await openWithWorker(app);
	expect(await cacheNames(app)).toContain(ASSETS);
	await app.close();

	await page.goto('/');
	await expect(hydrated(page)).toBeAttached();
	await expect
		.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length))
		.toBe(0);
	await expect.poll(() => cacheNames(page)).toEqual([]);
});

test('a static file opened once works with the server down, another does not', async ({ page, app }) => {
	const opened = '/glaube/fathers/ambrose-96.webp';
	const never = '/glaube/fathers/anselm-96.webp';
	await asInstalledApp(page);
	await openWithWorker(page);
	expect((await fetchInPage(page, opened)).status).toBe(200);
	await expect.poll(async () => paths(await cacheEntries(page, ASSETS))).toContain(opened);

	await goOffline(page, app);
	expect((await fetchInPage(page, opened)).status).toBe(200);
	expect((await fetchInPage(page, never)).status).toBe(0);
});

test('a deploy keeps unchanged files, replaces changed ones and clears the rest', async ({ page, app }) => {
	await asInstalledApp(page);
	await openWithWorker(page);
	const [oldBuild] = await buildCaches(page);
	for (const file of ['/pen.svg', '/plus.svg', '/favicon.svg']) await fetchInPage(page, file);
	await expect.poll(async () => paths(await cacheEntries(page, ASSETS))).toEqual(
		expect.arrayContaining(['/pen.svg', '/plus.svg', '/favicon.svg'])
	);
	const before = (await cacheEntries(page, ASSETS))!;
	// Mark the copy in the cache, to tell "kept" from "fetched again".
	await page.evaluate(async (name) => {
		const cache = await caches.open(name);
		const key = (await cache.keys()).find((r) => new URL(r.url).pathname === '/favicon.svg')!;
		await cache.put(key, new Response('kept'));
		// Left over from versions of the app before this one.
		await caches.open('cache-static-1700000000000');
		await caches.open('cache-build-1700000000000');
	}, ASSETS);

	await app.deploy('build-next');
	await page.goto('/');
	await expect.poll(() => buildCaches(page), { timeout: 60_000 }).not.toContain(oldBuild);
	await expect.poll(() => buildCaches(page)).toHaveLength(1);
	expect((await cacheNames(page)).filter((n) => n.startsWith('cache-static-'))).toEqual([]);

	await expect.poll(async () => paths(await cacheEntries(page, ASSETS))).not.toContain('/plus.svg');
	const after = (await cacheEntries(page, ASSETS))!;
	const entry = (list: string[], p: string) => list.find((e) => e.startsWith(p + '?'));
	expect(entry(after, '/favicon.svg')).toBe(entry(before, '/favicon.svg'));
	expect((await fetchInPage(page, '/favicon.svg')).body).toBe('kept');
	expect(entry(after, '/pen.svg')).toBeUndefined();

	// Opening it again stores the new version, which is then there offline.
	expect((await fetchInPage(page, '/pen.svg')).body).toContain('next deploy');
	await expect.poll(async () => paths(await cacheEntries(page, ASSETS))).toContain('/pen.svg');
	expect(entry((await cacheEntries(page, ASSETS))!, '/pen.svg')).not.toBe(entry(before, '/pen.svg'));
	await goOffline(page, app);
	expect((await fetchInPage(page, '/pen.svg')).body).toContain('next deploy');
});

test('a page opened online works offline', async ({ page, app }) => {
	await asInstalledApp(page);
	await openWithWorker(page);
	await page.goto('/glaube/gebete');
	await expect.poll(() => cacheEntries(page, PAGES)).toContain('/glaube/gebete');

	await goOffline(page, app);
	await page.goto('/glaube/gebete');
	await expect(hydrated(page)).toBeAttached();
});

/** Open a page, deploy, and let the new worker take over without opening it again. */
async function openThenDeploy(page: Page, app: AppServer) {
	await asInstalledApp(page);
	await openWithWorker(page);
	const [oldBuild] = await buildCaches(page);
	await page.goto('/glaube/gebete');
	await expect.poll(() => cacheEntries(page, PAGES)).toContain('/glaube/gebete');

	await app.deploy('build-next');
	await page.goto('/');
	await expect.poll(() => buildCaches(page), { timeout: 60_000 }).not.toContain(oldBuild);
}

test('a page opened before a deploy works offline while the HTTP cache has its files', async ({ page, app }) => {
	await openThenDeploy(page, app);
	await app.stop();
	await page.goto('/glaube/gebete');
	await expect(hydrated(page)).toBeAttached();
});

test('a page opened before a deploy works offline from the worker alone', async ({ page, app }) => {
	await openThenDeploy(page, app);
	await goOffline(page, app);
	await page.goto('/glaube/gebete');
	await expect(page.getByRole('heading', { level: 1, name: 'Gebete' })).toBeVisible();
	// Known bug: activating the new worker deletes the old build cache, but the
	// cached HTML still asks for the old chunks, so the page never comes to life.
	// Remove this line with the fix. Only what follows is expected to fail.
	test.fail();
	await expect(hydrated(page)).toBeAttached();
});

/** What a sync must have left behind for the two fixture recipes. */
async function expectRecipesOffline(page: Page) {
	await page.goto('/rezepte/schokokuchen');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Schokokuchen');
	await expect(page.getByText('Bei 180°C 40 Minuten backen.')).toBeVisible();
	await page.goto('/recipes/chocolate-cake');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Chocolate Cake');
	await expect(page.getByText('Bake at 180°C for 40 minutes.')).toBeVisible();
}
const syncedAt = (page: Page) => page.evaluate(() => localStorage.getItem('bocken-last-sync-time'));

/** Sync with the worker in place: forget the last one and start the app again. */
async function syncWithWorker(page: Page) {
	await asInstalledApp(page, 'ios', { autoSync: true });
	await openWithWorker(page);
	await page.evaluate(() => localStorage.removeItem('bocken-last-sync-time'));
	await page.reload();
	await expect.poll(() => syncedAt(page), { timeout: 90_000 }).not.toBeNull();
	// The sync reports success before the worker has stored the pages' data.
	await expect.poll(() => cacheEntries(page, PAGES), { timeout: 90_000 }).toEqual(
		expect.arrayContaining(['/rezepte/schokokuchen/__data.json', '/recipes/chocolate-cake/__data.json'])
	);
}

test('after a sync, German and English recipes open with the server down', async ({ page, app }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	await goOffline(page, app);
	await expectRecipesOffline(page);
});

// Not the same path: a device that knows it is offline reads recipes from
// IndexedDB, one that only can't reach the server uses the cached page data.
test('after a sync, German and English recipes open with the device offline', async ({ page, app }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	// Tell the two copies of the recipe apart.
	await page.evaluate(async () => {
		const done = <T>(r: IDBRequest<T>) =>
			new Promise<T>((resolve, reject) => {
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
		const db = await done(indexedDB.open('bocken-recipes'));
		const recipes = db.transaction('recipes_full', 'readwrite').objectStore('recipes_full');
		const recipe = await done(recipes.get('schokokuchen'));
		recipe.instructions[0].steps[0] = 'Schritt aus IndexedDB.';
		await done(recipes.put(recipe));
		db.close();
	});
	await goOffline(page, app);
	await page.context().setOffline(true);
	expect(await page.evaluate(() => navigator.onLine)).toBe(false);

	await expectRecipesOffline(page);
	await page.goto('/rezepte/schokokuchen');
	await expect(page.getByText('Schritt aus IndexedDB.')).toBeVisible();
});

test('the sync on the very first start is enough to open recipes offline', async ({ page, app }) => {
	test.setTimeout(240_000);
	await asInstalledApp(page, 'ios', { autoSync: true });
	await openWithWorker(page);
	await expect.poll(() => syncedAt(page), { timeout: 90_000 }).not.toBeNull();
	// Known bug: this sync runs before the worker controls the page, and sync.ts
	// skips pages, data and images without one (`navigator.serviceWorker.controller`)
	// but still reports success, so nothing tries again for a week. Remove this
	// line with the fix. Only what follows is expected to fail.
	test.fail();
	await expect.poll(() => cacheEntries(page, PAGES), { timeout: 60_000 }).toEqual(
		expect.arrayContaining(['/rezepte/schokokuchen/__data.json', '/recipes/chocolate-cake/__data.json'])
	);
	await goOffline(page, app);
	await expectRecipesOffline(page);
});

test('the sync takes thumbnails from the bocken.org stand-in, never the real site', async ({ page }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	await expect.poll(async () => (await cacheEntries(page, IMAGES))?.length ?? 0, { timeout: 90_000 }).toBeGreaterThan(0);

	const images = await page.evaluate(async (name) => {
		const cache = await caches.open(name);
		const out: { host: string; standIn: string | null }[] = [];
		for (const request of await cache.keys()) {
			const response = await cache.match(request);
			out.push({ host: new URL(request.url).host, standIn: response!.headers.get('x-e2e-stand-in') });
		}
		return out;
	}, IMAGES);
	expect(images.filter((i) => i.host === 'bocken.org').length).toBeGreaterThan(0);
	expect(images.filter((i) => i.host === 'bocken.org' && i.standIn !== '1')).toEqual([]);
});
