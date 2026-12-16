/**
 * How the service worker caches files from `static/`.
 *
 * A short list is precached on install; everything else is cached the first
 * time it is used. Entries are keyed by content hash in one cache that survives
 * deploys, so an update only fetches files that really changed.
 */

/** What has to work offline without having been opened first. Keep it small:
 *  every installed app downloads all of it. */
const PRECACHE = [
	/^\/favicon[^/]*$/,
	/^\/manifest\.json$/,
	/^\/fonts\/[^/]+\.woff2$/,
	// Loyalty-card codes, needed at a till with no reception.
	/^\/shopping\/[^/]+\.svg$/,
	// The exercise icons, for a workout in a gym with no reception. Not the videos.
	/^\/fitness\/motion\/icons\.svg$/,
	// Rosary mysteries and crucifix; not the Church Fathers' portraits (32 MB).
	/^\/glaube\/(?!fathers\/)[^/]+\/.+$|^\/glaube\/[^/]+\.(webp|svg)$/
];

export const isPrecached = (path: string): boolean => PRECACHE.some((re) => re.test(path));

/** `hashes` maps the URL pathname of each static file to its content hash. */
export function createStaticAssets(hashes: Record<string, string>) {
	const byPath = new Map(Object.entries(hashes));
	const keyOf = (path: string) => `${path}?v=${byPath.get(path)}`;

	async function download(cache: Cache, path: string): Promise<Response> {
		// `no-cache` revalidates, so old bytes from the HTTP cache can't end up
		// stored under the new hash.
		const response = await fetch(path, { cache: 'no-cache' });
		if (response.status === 200) {
			// Storage may be full; the response is still good.
			cache.put(keyOf(path), response.clone()).catch(() => {});
		}
		return response;
	}

	const lookup = (cache: Cache, path: string) => cache.match(keyOf(path), { ignoreVary: true });

	return {
		has: (path: string) => byPath.has(path),

		/** Cached copy if there is one, else the network (and keep it). */
		async serve(cache: Cache, path: string): Promise<Response> {
			return (await lookup(cache, path)) ?? download(cache, path);
		},

		/** Fetch the precache list, skipping what is already there. A failure is
		 *  not fatal: the file is cached on first use instead. */
		async precache(cache: Cache): Promise<void> {
			await Promise.allSettled(
				[...byPath.keys()].filter(isPrecached).map(async (path) => {
					if (await lookup(cache, path)) return;
					const response = await fetch(path, { cache: 'no-cache' });
					if (response.status === 200) await cache.put(keyOf(path), response);
				})
			);
		},

		/** Drop files that were changed or removed since they were cached. */
		async prune(cache: Cache): Promise<void> {
			const current = new Set([...byPath.keys()].map(keyOf));
			for (const request of await cache.keys()) {
				const url = new URL(request.url);
				if (!current.has(url.pathname + url.search)) await cache.delete(request);
			}
		}
	};
}
