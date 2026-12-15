import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { SAME_ORIGIN } from '../helpers/api';

// Detail pages live at `/<name-slug>-<last 8 hex of the id>`. A bare full id, a
// bare short id or a stale slug all redirect there; another user's record still
// 404s (it never leaks the canonical name through a redirect).

const BASE = 'http://localhost:4173';
const stamp = Date.now();
const ids = { contact: '', company: '', project: '' };
let a: APIRequestContext;
let b: APIRequestContext;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
	a = await request.newContext({ baseURL: BASE, extraHTTPHeaders: SAME_ORIGIN, storageState: storageStateFor('full') });
	b = await request.newContext({ baseURL: BASE, extraHTTPHeaders: SAME_ORIGIN, storageState: storageStateFor('anna') });
	const c = await a.post('/api/memento/contacts', { data: { name: { given: 'Johanna', family: `Peterson${stamp}` } } });
	expect(c.status()).toBe(201);
	ids.contact = (await c.json())._id;
	const co = await a.post('/api/memento/companies', { data: { name: `Slug Co ${stamp}` } });
	expect(co.ok()).toBeTruthy();
	ids.company = (await co.json())._id;
	const p = await a.post('/api/memento/projects', { data: { name: `Slug Project ${stamp}` } });
	expect(p.status()).toBe(201);
	ids.project = (await p.json())._id;
});

test.afterAll(async () => {
	await a.delete(`/api/memento/contacts/${ids.contact}`);
	await a.delete(`/api/memento/projects/${ids.project}`);
	await a.delete(`/api/memento/companies/${ids.company}`);
	await a.dispose();
	await b.dispose();
});

const short = (id: string) => id.slice(-8);

for (const [kind, base, slug] of [
	['contact', '/memento/c', () => `johanna-peterson${stamp}`],
	['company', '/memento/companies', () => `slug-co-${stamp}`],
	['project', '/memento/projects', () => `slug-project-${stamp}`]
] as const) {
	test(`${kind}: full id, short id and stale slug heal to the canonical url`, async () => {
		const id = ids[kind];
		const canonical = `${base}/${slug()}-${short(id)}`;
		for (const from of [`${base}/${id}`, `${base}/${short(id)}`, `${base}/old-name-${short(id)}?x=1`]) {
			const res = await a.get(from, { maxRedirects: 0 });
			expect(res.status(), from).toBe(308);
			expect(res.headers()['location'], from).toBe(from.endsWith('?x=1') ? `${canonical}?x=1` : canonical);
		}
		expect((await a.get(canonical, { maxRedirects: 0 })).status()).toBe(200);
		// Someone else's record: 404 under every spelling, never a redirect.
		for (const other of [`${base}/${id}`, canonical]) expect((await b.get(other, { maxRedirects: 0 })).status()).toBe(404);
	});
}

test('edit page heals too', async () => {
	const res = await a.get(`/memento/c/${ids.contact}/edit`, { maxRedirects: 0 });
	expect(res.status()).toBe(308);
	expect(res.headers()['location']).toBe(`/memento/c/johanna-peterson${stamp}-${short(ids.contact)}/edit`);
});
