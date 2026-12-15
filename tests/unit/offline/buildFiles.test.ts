import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installBuild, pruneBuilds } from '#lib/offline/buildFiles.ts';

const ORIGIN = 'https://example.test';
const key = (r: string | Request) => (typeof r === 'string' ? r : r.url.replace(ORIGIN, ''));

/** Just enough of the Cache API, keyed by path. `fetched` lists what addAll loaded. */
function fakeCache() {
	const store = new Map<string, Response>();
	const fetched: string[] = [];
	const cache = {
		match: async (r: string | Request) => store.get(key(r))?.clone(),
		put: async (r: string, res: Response) => void store.set(key(r), res),
		delete: async (r: Request) => store.delete(key(r)),
		keys: async () => [...store.keys()].map((k) => ({ url: ORIGIN + k })),
		addAll: async (urls: string[]) => {
			for (const u of urls) {
				fetched.push(u);
				store.set(u, new Response(u));
			}
		}
	} as unknown as Cache;
	return { cache, store, fetched };
}

const app = (v: string) => `/_app/immutable/entry/app.${v}.js`;
const SHARED = '/_app/immutable/chunks/shared.js';
const filesOf = (v: string) => [app(v), `/_app/immutable/nodes/1.${v}.js`, SHARED];
const pageFrom = (v: string) =>
	new Response(`<script>import("${app(v)}")</script>`, { headers: { 'content-type': 'text/html' } });

let clock = 0;
beforeEach(() => void vi.spyOn(Date, 'now').mockImplementation(() => ++clock));
afterEach(() => vi.restoreAllMocks());

describe('build files', () => {
	it('an update fetches only new files', async () => {
		const { cache, fetched } = fakeCache();
		await installBuild(cache, 'a', filesOf('a'));
		fetched.length = 0;
		await installBuild(cache, 'b', filesOf('b'));
		expect(fetched).toEqual([app('b'), '/_app/immutable/nodes/1.b.js']);
	});

	it('keeps an older build while a cached page is from it, then drops it', async () => {
		const { cache, store } = fakeCache();
		const pages = fakeCache();
		await installBuild(cache, 'a', filesOf('a'));
		await installBuild(cache, 'b', filesOf('b'));
		pages.store.set('/old', pageFrom('a'));
		pages.store.set('/new', pageFrom('b'));
		await pruneBuilds(cache, pages.cache, 'b');
		expect([...store.keys()]).toEqual(expect.arrayContaining([...filesOf('a'), ...filesOf('b')]));

		pages.store.set('/old', pageFrom('b'));
		await pruneBuilds(cache, pages.cache, 'b');
		expect([...store.keys()].sort()).toEqual(['/__builds/b', ...filesOf('b')].sort());
	});

	it('keeps at most three older builds, the newest', async () => {
		const { cache, store } = fakeCache();
		const pages = fakeCache();
		for (const v of ['a', 'b', 'c', 'd', 'e']) {
			await installBuild(cache, v, filesOf(v));
			pages.store.set(`/${v}`, pageFrom(v));
		}
		await pruneBuilds(cache, pages.cache, 'e');
		expect([...store.keys()].filter((k) => k.startsWith('/__builds/'))).toEqual(
			['b', 'c', 'd', 'e'].map((v) => `/__builds/${v}`)
		);
		expect(store.has(app('a'))).toBe(false);
		expect(store.has(SHARED)).toBe(true);
	});

	it('only HTML counts as a page, and unknown files go', async () => {
		const { cache, store } = fakeCache();
		const pages = fakeCache();
		await installBuild(cache, 'a', filesOf('a'));
		await installBuild(cache, 'b', filesOf('b'));
		store.set('/_app/immutable/stray.js', new Response(''));
		pages.store.set('/x/__data.json', new Response(app('a'), { headers: { 'content-type': 'application/json' } }));
		await pruneBuilds(cache, pages.cache, 'b');
		expect([...store.keys()].sort()).toEqual(['/__builds/b', ...filesOf('b')].sort());
	});
});
