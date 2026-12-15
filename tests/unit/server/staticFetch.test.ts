import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { HIKE_TRAVEL_URL } from '#lib/data/hikeTravel.generated.ts';
import { staticFetch } from '#lib/server/staticFetch.ts';

const ORIGIN = 'https://example.org';

async function run(input: string, init?: RequestInit) {
	const fetch = vi.fn(async () => new Response('network'));
	const response = await staticFetch({
		event: { url: new URL(`${ORIGIN}/hikes`) },
		request: new Request(new URL(input, ORIGIN), init),
		fetch
	} as never);
	return { response, fetch };
}

describe('staticFetch', () => {
	it('reads a static JSON file from disk, ignoring the cache-busting query', async () => {
		const { response, fetch } = await run(HIKE_TRAVEL_URL);
		expect(fetch).not.toHaveBeenCalled();
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(await response.text()).toBe(readFileSync('static/hikes-travel.json', 'utf8'));
	});

	it.each([
		['an API route', '/api/tasks', undefined],
		['a JSON path with no file behind it', '/no-such-file.json', undefined],
		['another origin', 'https://elsewhere.example/hikes-travel.json', undefined],
		['a write', '/hikes-travel.json', { method: 'POST' }],
		['an encoded climb out of static/', '/..%2Fpackage.json', undefined],
		['an absolute path behind a double slash', `${ORIGIN}/${process.cwd()}/package.json`, undefined]
	])('passes %s through', async (_name, input, init) => {
		const { response, fetch } = await run(input, init);
		expect(fetch).toHaveBeenCalledOnce();
		expect(await response.text()).toBe('network');
	});
});
