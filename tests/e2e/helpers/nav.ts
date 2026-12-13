import type { Page } from '@playwright/test';

/**
 * Navigate and wait until the page is interactive. SSR markup is present
 * immediately, but Svelte only attaches event handlers after hydration — a click
 * fired before then is a silent no-op. The root layout marks `<html data-hydrated>`
 * once it has mounted, which is the signal; on a cold dev server that can take
 * well over the couple of seconds a fixed wait used to allow.
 */
export async function gotoHydrated(page: Page, url: string): Promise<void> {
	await page.goto(url); // resolves on 'load'
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached', timeout: 30_000 });
	// Then a moment for what the page fetches on mount. Capped: pages holding a
	// live connection open (shopping-list SSE, fitness sync) never reach idle.
	await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
}

/** Accept the app's themed confirm() dialog (ConfirmDialog.svelte). */
export async function acceptConfirm(page: import('@playwright/test').Page): Promise<void> {
	await page.locator('button.confirm-btn.confirm').click();
}
