import type { Page } from '@playwright/test';
import {
	asInstalledApp, storedBuilds, cacheEntries, cacheNames, expect, fetchInPage, goOffline, hydrated,
	openWithWorker, test, type AppServer
} from '../helpers/pwa';
import { recipeDoc, withRecipes } from '../helpers/recipeDb';

// The service worker only exists in a production build and is only registered in
// the installed app, so nothing else in the suite touches it. Every test has a
// server of its own and stops it for real to go offline.

const ASSETS = 'cache-assets-v1';
const PAGES = 'cache-pages-v1';
const IMAGES = 'cache-images-v1';
const paths = (entries: string[] | null) => (entries ?? []).map((e) => e.split('?')[0]);

/** The app's own files the worker has. */
const appFiles = async (page: Page) =>
	((await cacheEntries(page, 'cache-immutable-v1')) ?? []).filter((e) => e.startsWith('/_app/'));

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
		// Of fitness only the file with all exercise icons, where there are any.
		const media = cached.filter((p) => p.startsWith('/fitness/') || p.startsWith('/glaube/fathers/'));
		expect(media.filter((p) => p !== '/fitness/motion/icons.svg')).toEqual([]);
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
	const [oldBuild] = await storedBuilds(page);
	const oldFiles = await appFiles(page);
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
	await expect.poll(() => storedBuilds(page), { timeout: 60_000 }).not.toContain(oldBuild);
	await expect.poll(() => storedBuilds(page)).toHaveLength(1);
	expect((await appFiles(page)).filter((f) => oldFiles.includes(f))).toEqual([]);
	expect((await cacheNames(page)).filter((n) => /^cache-(static|build)-/.test(n))).toEqual([]);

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
async function openThenDeploy(page: Page, app: AppServer): Promise<void> {
	await asInstalledApp(page);
	await openWithWorker(page);
	const [oldBuild] = await storedBuilds(page);
	await page.goto('/glaube/gebete');
	await expect.poll(() => cacheEntries(page, PAGES)).toContain('/glaube/gebete');

	await app.deploy('build-next');
	await page.goto('/');
	await expect.poll(() => storedBuilds(page), { timeout: 60_000 }).toHaveLength(2);
	expect(await storedBuilds(page)).toContain(oldBuild);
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
	await expect(hydrated(page)).toBeAttached();
});

/** What a sync must have left behind for the two fixture recipes. */
async function expectRecipesOffline(page: Page) {
	await page.goto('/rezepte/e2e_pwa_kuchen');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E Offlinekuchen');
	await expect(page.getByText('Offline bei 180°C backen.')).toBeVisible();
	await page.goto('/recipes/e2e_pwa_cake');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E Offline Cake');
	await expect(page.getByText('Bake offline at 180°C.')).toBeVisible();
}
/** Slugs of the recipes in IndexedDB. */
const storedSlugs = (page: Page): Promise<string[]> =>
	page.evaluate(
		() =>
			new Promise((resolve, reject) => {
				const open = indexedDB.open('bocken-recipes');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const keys = open.result.transaction('recipes_full').objectStore('recipes_full').getAllKeys();
					keys.onerror = () => reject(keys.error);
					keys.onsuccess = () => {
						open.result.close();
						resolve(keys.result as string[]);
					};
				};
			})
	);
/** When the last sync completed, as the app remembers it. */
const syncedAt = (page: Page): Promise<string | null> =>
	page.evaluate(async () => {
		const mark = await (await caches.open('cache-pages-v1')).match('/__full-sync');
		return mark ? mark.text() : null;
	});

/** Start the app for the first time and let its sync finish. */
async function syncWithWorker(page: Page) {
	await asInstalledApp(page, 'ios', { autoSync: true });
	await openWithWorker(page);
	await expect.poll(() => syncedAt(page), { timeout: 90_000 }).not.toBeNull();
}

/** Listings come from the synced recipes too, under the names of their language. */
async function expectListingsOffline(page: Page) {
	for (const [url, recipe] of [
		['/rezepte/category/Kuchen', 'e2e_pwa_kuchen'],
		['/rezepte/tag/e2e-offline', 'e2e_pwa_kuchen'],
		['/recipes/category/Cake', 'e2e_pwa_cake'],
		['/recipes/tag/e2e-offline-en', 'e2e_pwa_cake']
	]) {
		await page.goto(url);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(url.split('/').pop()!);
		// Cards are added in batches while scrolling.
		await expect(async () => {
			await page.mouse.wheel(0, 5000);
			await expect(page.locator(`a[href$="/${recipe}"]`).first()).toBeAttached({ timeout: 500 });
		}).toPass({ timeout: 20_000 });
	}
}

test('after a sync, recipes and listings open with the server down', async ({ page, app }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	// None of it may come from cached page data: a sync that fetches that for
	// every recipe, category and tag is 65 MB.
	const data = (await cacheEntries(page, PAGES))!.filter((p) => /^\/(rezepte|recipes)\/.+__data\.json$/.test(p));
	expect(data.filter((p) => !p.includes('/favorites/'))).toEqual([]);

	await goOffline(page, app);
	expect(await page.evaluate(() => navigator.onLine)).toBe(true);
	await expectRecipesOffline(page);
	await expectListingsOffline(page);
});

test('after a sync, recipes and listings open with the device offline', async ({ page, app }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	await goOffline(page, app);
	await page.context().setOffline(true);
	expect(await page.evaluate(() => navigator.onLine)).toBe(false);
	await expectRecipesOffline(page);
	await expectListingsOffline(page);
});

test('a recipe opened online is read from the synced copy offline, not from an older cached answer', async ({ page, app }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	// By a link, so the page's data is fetched on its own.
	await page.goto('/rezepte/tag/e2e-offline');
	await page.locator('a[href$="/e2e_pwa_kuchen"]').first().click();
	await expect(page.getByText('Offline bei 180°C backen.')).toBeVisible();
	await page.evaluate(async () => {
		const done = <T>(r: IDBRequest<T>) =>
			new Promise<T>((resolve, reject) => {
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
		const db = await done(indexedDB.open('bocken-recipes'));
		const recipes = db.transaction('recipes_full', 'readwrite').objectStore('recipes_full');
		const recipe = await done(recipes.get('e2e_pwa_kuchen'));
		recipe.instructions[0].steps[0] = 'Schritt aus IndexedDB.';
		await done(recipes.put(recipe));
		db.close();
	});
	await page.goto('/rezepte/tag/e2e-offline');
	await goOffline(page, app);
	await page.locator('a[href$="/e2e_pwa_kuchen"]').first().click();
	await expect(page.getByText('Schritt aus IndexedDB.')).toBeVisible();
});

test('starting the app again picks up edited, renamed and deleted recipes, and fetches no others', async ({ page, app }) => {
	test.setTimeout(240_000);
	const slug = `e2e_pwa_${Date.now()}`;
	const [edited, renamed, deleted] = ['a', 'b', 'c'].map((s) => recipeDoc(`${slug}_${s}`, `Alt ${s}.`));
	const docs = [edited, renamed, deleted];
	await withRecipes(async (recipes) => {
		try {
			await recipes.insertMany(docs);
			await syncWithWorker(page);

			await recipes.updateOne({ _id: edited._id }, { $set: { 'instructions.0.steps.0': 'Neu a.', updatedAt: new Date() } });
			await recipes.updateOne({ _id: renamed._id }, { $set: { short_name: `${slug}_neu`, updatedAt: new Date() } });
			await recipes.deleteOne({ _id: deleted._id });

			// The full sync is not due; this is only the check on every start.
			const before = await syncedAt(page);
			const orphan = '/static/rezepte/thumb/e2e-no-recipe.webp';
			await page.evaluate(async ([name, url]) => (await caches.open(name)).put(url, new Response('x')), [IMAGES, orphan]);
			const answer = page.waitForResponse((r) => r.url().endsWith('/offline-db') && r.request().method() === 'POST');
			await page.goto('/glaube');
			const changes = await (await answer).json();
			expect(changes.full.length).toBeLessThan(Object.keys(changes.hashes).length / 2);
			await expect.poll(() => storedSlugs(page)).toContain(`${slug}_neu`);
			expect(await syncedAt(page)).toBe(before);
			// Images no recipe has any more go, the others stay.
			await expect.poll(() => cacheEntries(page, IMAGES)).not.toContain(orphan);
			expect((await cacheEntries(page, IMAGES))!.length).toBeGreaterThan(0);
			const stored = await storedSlugs(page);
			expect(stored).not.toContain(`${slug}_b`);
			expect(stored).not.toContain(`${slug}_c`);
		} finally {
			await recipes.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
		}
	});
	await goOffline(page, app);
	await page.goto(`/rezepte/${slug}_a`);
	await expect(page.getByText('Neu a.')).toBeVisible();
	await page.goto(`/rezepte/${slug}_neu`);
	await expect(page.getByText('Alt b.')).toBeVisible();
});

test('a recipe that is not on the device says so', async ({ page, app }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	await goOffline(page, app);
	await page.goto('/rezepte/gibt-es-nicht');
	await expect(page.getByText('503')).toBeVisible();
});

test('recipes synced by the previous app version survive the update', async ({ page, app }) => {
	await asInstalledApp(page);
	await openWithWorker(page);
	// A page without the app's scripts, so nothing holds the database open.
	await page.goto('/favicon.svg');
	await page.evaluate(async () => {
		await new Promise((resolve, reject) => {
			const r = indexedDB.deleteDatabase('bocken-recipes');
			r.onsuccess = resolve;
			r.onerror = reject;
		});
		const steps = (text: string) => [{ name: '', steps: [text] }];
		const common = { _id: '1', icon: '🍫', images: [], seasonRanges: [], macros: null, ingredients: [] };
		const de = { ...common, short_name: 'altkuchen', name: 'Altkuchen', category: 'Kuchen', tags: ['alt'], description: '' };
		const en = { short_name: 'old-cake', name: 'Old Cake', category: 'Cake', tags: ['old'], description: '', translationStatus: 'approved' };
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const r = indexedDB.open('bocken-recipes', 3);
			r.onupgradeneeded = () => {
				r.result.createObjectStore('recipes_brief', { keyPath: 'short_name' }).createIndex('category', 'category');
				r.result.createObjectStore('recipes_full', { keyPath: 'short_name' });
				r.result.createObjectStore('meta', { keyPath: 'key' });
			};
			r.onsuccess = () => resolve(r.result);
			r.onerror = () => reject(r.error);
		});
		const tx = db.transaction(['recipes_brief', 'recipes_full', 'meta'], 'readwrite');
		tx.objectStore('recipes_brief').put({ ...de, translations: { en } });
		tx.objectStore('recipes_full').put({
			...de,
			instructions: steps('Alter Schritt.'),
			translations: { en: { ...en, ingredients: [], instructions: steps('Old step.') } }
		});
		tx.objectStore('meta').put({ key: 'lastSync', value: new Date().toISOString(), recipeCount: 1 });
		await new Promise((resolve) => (tx.oncomplete = resolve));
		db.close();
	});
	await goOffline(page, app);
	await page.goto('/rezepte/altkuchen');
	await expect(page.getByText('Alter Schritt.')).toBeVisible();
	await page.goto('/recipes/old-cake');
	await expect(page.getByText('Old step.')).toBeVisible();
	await page.goto('/recipes/category/Cake');
	await expect(page.locator('a[href$="/old-cake"]').first()).toBeAttached();
});

test('the sync on the very first start is complete once it says so', async ({ page }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	const pages = (await cacheEntries(page, PAGES))!;
	expect(pages).toEqual(expect.arrayContaining(['/glaube/gebete', '/faith/prayers/__data.json', '/rezepte/tag', '/recipes/season']));
	const wanted = await page.evaluate(
		() =>
			new Promise<number>((resolve) => {
				const open = indexedDB.open('bocken-recipes');
				open.onsuccess = () => {
					const rows = open.result.transaction('recipes_brief').objectStore('recipes_brief').getAll();
					rows.onsuccess = () => {
						open.result.close();
						resolve(new Set(rows.result.filter((r) => r.images?.length).map((r) => r.images[0].mediapath)).size);
					};
				};
			})
	);
	expect(wanted).toBeGreaterThan(0);
	expect((await cacheEntries(page, IMAGES))!.filter((p) => p.startsWith('/static/rezepte/thumb/'))).toHaveLength(wanted);
});

test('a sync cut short is not taken for done, and the next start completes it', async ({ page, app }) => {
	test.setTimeout(240_000);
	await asInstalledApp(page, 'ios', { autoSync: true });
	await openWithWorker(page);
	await expect.poll(async () => (await storedSlugs(page)).length, { timeout: 60_000 }).toBeGreaterThan(0);
	await app.stop();
	// The store says so where the sync state is shown.
	await expect(page.getByText(/Noch nicht alles gespeichert|Not everything is saved/)).toBeAttached({ timeout: 90_000 });
	expect(await syncedAt(page)).toBeNull();

	await app.start();
	await page.goto('/');
	await expect.poll(() => syncedAt(page), { timeout: 90_000 }).not.toBeNull();
});

test('the app notices that a normal tab deleted its caches, and syncs again', async ({ page, context }) => {
	test.setTimeout(240_000);
	await syncWithWorker(page);
	await page.goto('about:blank');
	const tab = await context.newPage();
	await tab.goto('/');
	await expect.poll(() => cacheNames(tab)).toEqual([]);
	await tab.close();

	await openWithWorker(page);
	await expect.poll(() => syncedAt(page), { timeout: 90_000 }).not.toBeNull();
	expect((await cacheEntries(page, IMAGES))!.length).toBeGreaterThan(0);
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
