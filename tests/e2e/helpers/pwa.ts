import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Page } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** The test build, and the "deploy after it" derived by scripts/e2e/next-deploy.mjs. */
export type Build = 'build' | 'build-next';

/** A server of this test's own, so it can be stopped or replaced for real
 *  without disturbing the one every other spec uses. */
export class AppServer {
	private child: ChildProcess | null = null;
	readonly origin: string;

	constructor(private readonly port: number) {
		this.origin = `http://localhost:${port}`;
	}

	async start(build: Build = 'build'): Promise<void> {
		let output = '';
		const child = spawn('node', ['scripts/e2e/serve.mjs', `.e2e-build/${build}`], {
			cwd: ROOT,
			env: { ...process.env, PORT: String(this.port) }
		});
		child.stdout!.on('data', (d) => (output += d));
		child.stderr!.on('data', (d) => (output += d));
		this.child = child;
		await expect
			.poll(
				async () => {
					if (child.exitCode !== null) throw new Error(`server exited:\n${output}`);
					return fetch(`${this.origin}/api/ping`).then((r) => r.ok, () => false);
				},
				{ timeout: 60_000, message: 'the test app server answers' }
			)
			.toBe(true);
	}

	/** Gone, open connections included — what an outage looks like. */
	async stop(): Promise<void> {
		const child = this.child;
		this.child = null;
		if (!child || child.exitCode !== null) return;
		const exited = new Promise((r) => child.once('exit', r));
		child.kill('SIGKILL');
		await exited;
	}

	async deploy(build: Build): Promise<void> {
		await this.stop();
		await this.start(build);
	}
}

/** `app`: a running server per test. Relative URLs in `page.goto` go to it. */
export const test = base.extend<{ app: AppServer }>({
	app: async ({}, use, testInfo) => {
		const app = new AppServer(4200 + testInfo.parallelIndex);
		await app.start();
		await use(app);
		await app.stop();
	},
	baseURL: async ({ app }, use) => use(app.origin)
});
export { expect };

/** How the installed app shows itself to the site, one sign at a time: an iOS
 *  home-screen app, an Android or desktop PWA, the Tauri shell. */
export type AppKind = 'ios' | 'standalone' | 'tauri';

/** Pages whose test is about the sync. */
const syncing = new WeakSet<Page>();

/**
 * Look like the installed app: the site registers its worker only there.
 *
 * The installed app also syncs all recipes on its first start, which stores
 * pages in the same caches a test may be looking at. So `openWithWorker` marks
 * it as done first, unless the test is about syncing (`autoSync: true`).
 */
export async function asInstalledApp(page: Page, kind: AppKind = 'ios', { autoSync = false } = {}): Promise<void> {
	if (autoSync) syncing.add(page);
	await page.addInitScript(
		({ kind }) => {
			if (kind === 'tauri') (window as any).__TAURI__ = {};
			else if (kind === 'ios') Object.defineProperty(navigator, 'standalone', { value: true });
			else {
				const real = window.matchMedia.bind(window);
				window.matchMedia = (query) => {
					const list = real(query);
					if (query === '(display-mode: standalone)') Object.defineProperty(list, 'matches', { value: true });
					return list;
				};
			}
		},
		{ kind }
	);
}

/**
 * Server down, and the browser's HTTP cache empty: what is left is what the
 * worker stored itself. Hashed chunks are cacheable for a year, so a test that
 * only stops the server can pass on the HTTP cache while the worker has nothing
 * — until the browser evicts it, which on a phone it does.
 */
export async function goOffline(page: Page, app: AppServer): Promise<void> {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Network.clearBrowserCache');
	await cdp.detach();
	await app.stop();
}

/** Path + query of every entry in the cache, or null if it doesn't exist. */
export function cacheEntries(page: Page, name: string): Promise<string[] | null> {
	return page.evaluate(async (n) => {
		if (!(await caches.has(n))) return null;
		const keys = await (await caches.open(n)).keys();
		return keys.map((r) => new URL(r.url)).map((u) => u.pathname + u.search);
	}, name);
}

export const cacheNames = (page: Page): Promise<string[]> => page.evaluate(() => caches.keys());

/** The builds whose files the worker has, by version. */
export async function storedBuilds(page: Page): Promise<string[]> {
	return ((await cacheEntries(page, 'cache-immutable-v1')) ?? []).filter((e) => e.startsWith('/__builds/'));
}

/** Open the app and wait until its worker has installed and controls the page. */
export async function openWithWorker(page: Page, url = '/'): Promise<void> {
	if (!syncing.has(page)) {
		// From a page without the app's scripts, so it is there before they run.
		await page.goto('/favicon.svg');
		await page.evaluate(async () => {
			const pages = await caches.open('cache-pages-v1');
			await pages.put('/__full-sync', new Response(String(Date.now())));
		});
	}
	await page.goto(url);
	await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 });
}

/** Fetch from inside the page, so the worker answers. Status 0: failed. */
export const fetchInPage = (page: Page, url: string): Promise<{ status: number; body: string }> =>
	page.evaluate(
		(u) => fetch(u).then(async (r) => ({ status: r.status, body: await r.text() }), () => ({ status: 0, body: '' })),
		url
	);

export const hydrated = (page: Page) => page.locator('html[data-hydrated]');
