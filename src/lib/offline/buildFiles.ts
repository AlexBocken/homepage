/**
 * The app's own files (JS, CSS) in the service worker's cache.
 *
 * Their names contain a hash, so one cache serves every build, and an update only
 * fetches files that are new. A cached page needs the files of the build that
 * rendered it, so those stay until no cached page is from that build any more.
 * Which files belong to a build is noted next to them, under `LIST`.
 */
const LIST = '/__builds/';
/** Builds kept for cached pages besides the current one. A page visited once
 *  could otherwise hold on to its build for good. */
const KEEP = 3;

type BuildList = { files: string[]; installed: number };

const pathOf = (request: Request) => new URL(request.url).pathname;
/** The file every page of a build loads, and no other build has. */
const entryOf = (files: string[]) => files.find((f) => /\/entry\/app\.[^/]+\.js$/.test(f));

/** Store a build's files, all or nothing: throws if one can't be fetched. */
export async function installBuild(cache: Cache, version: string, files: string[]): Promise<void> {
	const have = new Set((await cache.keys()).map(pathOf));
	await cache.addAll(files.filter((f) => !have.has(f)));
	const list: BuildList = { files, installed: Date.now() };
	await cache.put(LIST + version, new Response(JSON.stringify(list)));
}

/** Drop the files that neither the current build nor a page in `pages` needs. */
export async function pruneBuilds(cache: Cache, pages: Cache, version: string): Promise<void> {
	const requests = await cache.keys();
	const older: (BuildList & { path: string })[] = [];
	const keep = new Set<string>();
	for (const path of requests.map(pathOf).filter((p) => p.startsWith(LIST))) {
		const list: BuildList = await (await cache.match(path))!.json();
		if (path === LIST + version) for (const file of [path, ...list.files]) keep.add(file);
		else older.push({ ...list, path });
	}

	const needed = new Set<string>();
	if (older.length > 0) {
		for (const request of await pages.keys()) {
			const page = await pages.match(request);
			if (!page?.headers.get('content-type')?.includes('text/html')) continue;
			const html = await page.text();
			for (const build of older) {
				const entry = entryOf(build.files);
				if (entry && html.includes(entry)) needed.add(build.path);
			}
		}
	}
	older
		.filter((b) => needed.has(b.path))
		.sort((a, b) => b.installed - a.installed)
		.slice(0, KEEP)
		.forEach((b) => [b.path, ...b.files].forEach((file) => keep.add(file)));

	for (const request of requests) {
		if (!keep.has(pathOf(request))) await cache.delete(request);
	}
}
