import { test, expect } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// The mindfulness recordings page. Only barbara gets the homepage button;
// alexander may open the page but doesn't see the button. The e2e stack ships
// no recordings, so the page shows its empty state. Access rules per role are
// pinned in permissions/matrix.spec.ts.

test.describe('as barbara', () => {
	test.use({ storageState: storageStateFor('barbara') });

	test('homepage button leads to the page', async ({ page }) => {
		await gotoHydrated(page, '/');
		const link = page.locator('a[href="/achtsamkeit"], a[href="/mindfulness"]');
		await expect(link).toHaveCount(1);
		await link.click();
		await expect(page).toHaveURL(/\/(achtsamkeit|mindfulness)$/);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Achtsamkeit|Mindfulness/);
	});

	test('both language slugs render', async ({ page }) => {
		await gotoHydrated(page, '/achtsamkeit');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Achtsamkeit');
		await gotoHydrated(page, '/mindfulness');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mindfulness');
	});
});

test.describe('as alexander', () => {
	test.use({ storageState: storageStateFor('owner') });

	test('no homepage button, but the page opens', async ({ page }) => {
		await gotoHydrated(page, '/');
		await expect(page.locator('a[href="/achtsamkeit"], a[href="/mindfulness"]')).toHaveCount(0);
		await gotoHydrated(page, '/achtsamkeit');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Achtsamkeit');
	});
});
