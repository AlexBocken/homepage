import { test as base, request as playwrightRequest } from '@playwright/test';

/**
 * What a browser on the app sends with every request that changes something.
 * Playwright's API client doesn't, and SvelteKit answers 403 to a form POST or a
 * DELETE without it. `vite dev` skips that check, the build doesn't, and a
 * cleanup in a `finally` fails silently.
 */
export const SAME_ORIGIN = { origin: 'http://localhost:4173' };

/** `test` with a `request` fixture that sends it. `page.request` belongs to the
 *  page: pass `{ headers: SAME_ORIGIN }` there. */
export const test = base.extend({
	request: async ({ baseURL, storageState }, use) => {
		const ctx = await playwrightRequest.newContext({ baseURL, storageState, extraHTTPHeaders: SAME_ORIGIN });
		await use(ctx);
		await ctx.dispose();
	}
});
