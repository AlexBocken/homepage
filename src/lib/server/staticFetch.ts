import { readFile } from 'node:fs/promises';
import type { HandleFetch } from '@sveltejs/kit/hooks';
import { resolveStaticAsset } from './staticAsset';

/**
 * Serve same-origin `fetch('/….json')` calls made during SSR from disk.
 *
 * SvelteKit answers an `event.fetch` of one of our own *routes* in-process, but
 * a static asset it requests over HTTP from the page's public origin. In
 * production that left the server, went out to the router and came back in
 * through nginx for every hike page rendered (the travel table, the track, the
 * photo payload). The files sit next to the server bundle, so read them there.
 *
 * Only the server side changes: the response is still inlined for hydration,
 * and in the browser the same `fetch` gets the cacheable static URL.
 */
export const staticFetch: HandleFetch = async ({ event, request, fetch }) => {
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== event.url.origin || !url.pathname.endsWith('.json')) {
		return fetch(request);
	}

	// The URL parser has already collapsed any `..`, and the path is left
	// percent-encoded, so it cannot climb out of the static directory. All
	// leading slashes go: one left over would make the path absolute.
	const name = url.pathname.replace(/^\/+/, '');
	let body: Buffer;
	try {
		body = await readFile(resolveStaticAsset(name));
	} catch {
		// Not a static file (or not readable): let SvelteKit route it.
		return fetch(request);
	}
	return new Response(new Uint8Array(body), { headers: { 'content-type': 'application/json' } });
};
