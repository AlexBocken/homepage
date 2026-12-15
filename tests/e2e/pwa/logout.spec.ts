import { request, type Page } from '@playwright/test';
import { storageStateFor, userByKey } from '../helpers/auth';
import { asInstalledApp, cacheEntries, cacheNames, expect, openWithWorker, test } from '../helpers/pwa';

// What stays on the device when someone logs out of the installed app, and whose
// account a workout recorded offline goes to.

const PAGES = 'cache-pages-v1';
const IMAGES = 'cache-images-v1';
const ME = userByKey('fitness').username;

test.use({ storageState: storageStateFor('fitness') });
test.setTimeout(120_000);

const workout = (name: string) => ({
	name,
	startTime: new Date(Date.now() - 45 * 60_000).toISOString(),
	endTime: new Date(Date.now() - 15 * 60_000).toISOString(),
	exercises: [{ exerciseId: 'squat-barbell', name: 'Squat', sets: [{ weight: 20, reps: 5, completed: true }] }]
});
/** The server refuses this one, so it stays in the queue. */
const broken = { name: '' };

type Entry = { data: unknown; owner?: string };

function outbox(page: Page, add: Entry[] = []): Promise<{ name: string; owner?: string }[]> {
	return page.evaluate(
		(add) =>
			new Promise((resolve, reject) => {
				const open = indexedDB.open('fitness-outbox', 1);
				open.onupgradeneeded = () => open.result.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const tx = open.result.transaction('sessions', 'readwrite');
					const store = tx.objectStore('sessions');
					for (const entry of add) store.add({ ...entry, queuedAt: Date.now() });
					const all = store.getAll();
					tx.oncomplete = () => {
						open.result.close();
						resolve(all.result.map((e) => ({ name: e.data.name, owner: e.owner })));
					};
				};
			}),
		add
	);
}

async function openApp(page: Page) {
	await asInstalledApp(page);
	await openWithWorker(page);
}

async function clickLogout(page: Page) {
	await page.locator('label.avatar').click();
	await page.locator('#options').getByRole('link', { name: /log ?out|abmelden/i }).click();
}

const loggedIn = async (page: Page) => !!(await (await page.request.get('/auth/session')).json())?.user;

test('logging out uploads waiting workouts and leaves nothing personal', async ({ page, app }) => {
	const name = `E2E Outbox ${Date.now()}`;
	await openApp(page);
	await page.goto('/fitness/stats');
	await expect.poll(() => cacheEntries(page, PAGES)).toContain('/fitness/stats');
	await page.goto('/');
	await page.evaluate(async (images) => {
		const cache = await caches.open(images);
		await cache.put('/api/memento/photos/a.webp?thumb=1', new Response('x'));
		await cache.put('/static/rezepte/thumb/a.webp', new Response('x'));
		await caches.open('memento-offline-v1');
		localStorage.setItem('bocken-favorites', '["1"]');
		localStorage.setItem('memento-offline', '1');
	}, IMAGES);
	await outbox(page, [{ data: workout(name), owner: ME }]);

	const upload = page.waitForResponse((r) => r.url().endsWith('/api/fitness/sessions') && r.request().method() === 'POST');
	await clickLogout(page);
	const saved = await upload;
	expect(saved.status()).toBe(201);

	await expect(page.locator('a.login-link')).toBeVisible();
	expect(await loggedIn(page)).toBe(false);
	// It is in the account; remove it again.
	const me = await request.newContext({
		baseURL: app.origin,
		storageState: storageStateFor('fitness'),
		extraHTTPHeaders: { origin: app.origin }
	});
	const { sessions } = await (await me.get('/api/fitness/sessions?limit=50')).json();
	const uploaded = sessions.filter((s: { name: string }) => s.name === name);
	expect(uploaded).toHaveLength(1);
	expect((await me.delete(`/api/fitness/sessions/${uploaded[0]._id}`)).ok()).toBe(true);
	await me.dispose();

	expect(await outbox(page)).toEqual([]);
	expect((await cacheEntries(page, PAGES)) ?? []).not.toContain('/fitness/stats');
	// Nothing cached since then knows the name either.
	const withName = await page.evaluate(
		async ([pages, who]) => {
			const cache = await caches.open(pages);
			const found = [];
			for (const r of await cache.keys()) if ((await (await cache.match(r))!.text()).includes(who)) found.push(r.url);
			return found;
		},
		[PAGES, userByKey('fitness').name]
	);
	expect(withName).toEqual([]);
	expect(await cacheNames(page)).not.toContain('memento-offline-v1');
	const images = (await cacheEntries(page, IMAGES))!;
	expect(images.filter((e) => e.startsWith('/api/'))).toEqual([]);
	expect(images).toContain('/static/rezepte/thumb/a.webp');
	expect(await page.evaluate(() => [localStorage.getItem('bocken-favorites'), localStorage.getItem('memento-offline')])).toEqual([null, null]);
});

test('a workout that cannot be uploaded: asks first, and cancelling keeps everything', async ({ page }) => {
	await openApp(page);
	await outbox(page, [{ data: broken, owner: ME }, { data: { name: 'Fremd' }, owner: 'jemand-anders' }]);

	await clickLogout(page);
	await expect(page.locator('button.confirm-btn.confirm')).toBeVisible();
	await page.locator('button.confirm-btn.cancel').click();
	await expect(page.locator('button.confirm-btn.confirm')).toBeHidden();
	expect(await loggedIn(page)).toBe(true);
	expect(await outbox(page)).toHaveLength(2);

	await page.keyboard.press('Escape');
	await page.reload();
	await clickLogout(page);
	await page.locator('button.confirm-btn.confirm').click();
	await expect(page.locator('a.login-link')).toBeVisible();
	// Only the workouts of the one who logged out.
	expect(await outbox(page)).toEqual([{ name: 'Fremd', owner: 'jemand-anders' }]);
});

test('a workout is never uploaded to another account; one without an owner is claimed', async ({ page }) => {
	const names = { other: `E2E Fremd ${Date.now()}`, old: `E2E Alt ${Date.now()}` };
	await openApp(page);
	await outbox(page, [{ data: workout(names.other), owner: 'jemand-anders' }, { data: workout(names.old) }]);

	const posted: string[] = [];
	page.on('request', (r) => {
		if (r.url().endsWith('/api/fitness/sessions') && r.method() === 'POST') posted.push(r.postDataJSON().name);
	});
	const upload = page.waitForResponse((r) => r.url().endsWith('/api/fitness/sessions') && r.request().method() === 'POST');
	await page.goto('/fitness/stats');
	const { session } = await (await upload).json();
	await expect.poll(() => outbox(page)).toEqual([{ name: names.other, owner: 'jemand-anders' }]);
	expect(posted).toEqual([names.old]);
	const removed = await page.evaluate((id) => fetch(`/api/fitness/sessions/${id}`, { method: 'DELETE' }).then((r) => r.ok), session._id);
	expect(removed).toBe(true);
});

test('without a connection nothing is deleted, and it says why', async ({ page, app }) => {
	await openApp(page);
	await outbox(page, [{ data: workout('Wartet'), owner: ME }]);
	await app.stop();
	await clickLogout(page);
	await expect(page.getByText(/Keine Verbindung|No connection/)).toBeVisible();
	expect(await outbox(page)).toEqual([{ name: 'Wartet', owner: ME }]);
	expect(await cacheEntries(page, PAGES)).toContain('/');
});

test('opening a section again leaves pages cached within the hour alone', async ({ page }) => {
	await openApp(page);
	await page.goto('/fitness/stats');
	await expect.poll(() => cacheEntries(page, PAGES)).toContain('/fitness/exercises/__data.json');
	const mark = (path: string, age: number) =>
		page.evaluate(
			async ([pages, path, age]) => {
				const date = new Date(Date.now() - (age as number)).toUTCString();
				await (await caches.open(pages as string)).put(path as string, new Response('marked', { headers: { date } }));
			},
			[PAGES, path, age]
		);
	const read = (path: string) =>
		page.evaluate(async ([pages, path]) => (await (await caches.open(pages)).match(path))!.text(), [PAGES, path]);
	await mark('/fitness/exercises', 10 * 60_000);
	await mark('/fitness/nutrition', 2 * 3_600_000);
	await page.goto('/fitness/stats');
	await expect.poll(() => read('/fitness/nutrition')).not.toBe('marked');
	expect(await read('/fitness/exercises')).toBe('marked');
});
