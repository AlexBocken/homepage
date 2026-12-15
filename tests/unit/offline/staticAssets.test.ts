import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStaticAssets, isPrecached } from '#lib/offline/staticAssets.ts';

const ORIGIN = 'https://example.test';

/** Just enough of the Cache API, keyed by path + query. */
function fakeCache() {
	const store = new Map<string, Response>();
	const key = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url.replace(ORIGIN, ''));
	const cache = {
		match: async (r: string) => store.get(key(r))?.clone(),
		put: async (r: string, res: Response) => void store.set(key(r), res),
		delete: async (r: { url: string }) => store.delete(key(r)),
		keys: async () => [...store.keys()].map((k) => ({ url: ORIGIN + k }))
	} as unknown as Cache;
	return { cache, store };
}

const fetchMock = vi.fn(async (path: string) => new Response(`body of ${path}`));
beforeEach(() => {
	fetchMock.mockClear();
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('isPrecached', () => {
	it.each([
		['/favicon.svg', true],
		['/manifest.json', true],
		['/fonts/crosses.woff2', true],
		['/shopping/cumulus.svg', true],
		['/glaube/joyful/3-adoration-of-the-shepards.webp', true],
		['/glaube/luminous/3.x.jpg', true],
		['/fonts/crosses.ttf', false],
		['/glaube/fathers/ambrose-128.webp', false],
		['/fitness/exercises/x/video.mp4', false],
		['/fitness/pose_landmarker_lite.task', false],
		['/hikes-travel.json', false]
	])('%s → %s', (path, expected) => expect(isPrecached(path)).toBe(expected));
});

describe('createStaticAssets', () => {
	it('precaches only the short list, and nothing twice', async () => {
		const { cache, store } = fakeCache();
		const assets = createStaticAssets({ '/favicon.svg': 'a1', '/fitness/big.wasm': 'b1' });
		await assets.precache(cache);
		await assets.precache(cache);
		expect([...store.keys()]).toEqual(['/favicon.svg?v=a1']);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		// Past the HTTP cache, or old bytes could be stored under the new hash.
		expect(fetchMock).toHaveBeenCalledWith('/favicon.svg', { cache: 'no-cache' });
	});

	it('survives a failed precache download', async () => {
		const { cache } = fakeCache();
		fetchMock.mockRejectedValueOnce(new TypeError('offline'));
		await expect(createStaticAssets({ '/favicon.svg': 'a1' }).precache(cache)).resolves.toBeUndefined();
	});

	it('caches other files on first use', async () => {
		const { cache } = fakeCache();
		const assets = createStaticAssets({ '/fitness/big.wasm': 'b1' });
		await assets.serve(cache, '/fitness/big.wasm');
		const second = await assets.serve(cache, '/fitness/big.wasm');
		expect(await second.text()).toBe('body of /fitness/big.wasm');
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(fetchMock).toHaveBeenCalledWith('/fitness/big.wasm', { cache: 'no-cache' });
	});

	it('does not cache errors', async () => {
		const { cache, store } = fakeCache();
		fetchMock.mockResolvedValueOnce(new Response('', { status: 502 }));
		expect((await createStaticAssets({ '/a.png': 'a1' }).serve(cache, '/a.png')).status).toBe(502);
		expect(store.size).toBe(0);
	});

	it('after a deploy keeps unchanged files and drops changed and removed ones', async () => {
		const { cache, store } = fakeCache();
		const before = createStaticAssets({ '/same.png': '1', '/changed.png': '1', '/gone.png': '1' });
		for (const p of ['/same.png', '/changed.png', '/gone.png']) await before.serve(cache, p);
		await createStaticAssets({ '/same.png': '1', '/changed.png': '2' }).prune(cache);
		expect([...store.keys()]).toEqual(['/same.png?v=1']);
	});
});
