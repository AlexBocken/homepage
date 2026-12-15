import { expect } from '@playwright/test';
import { test } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

/**
 * The fat-composition list has to read the same in the diary and in the averages —
 * an omega total heading the acids it is the sum of, not a flat list where nothing
 * says EPA is already counted two rows above.
 */

test.use({ storageState: storageStateFor('fitness') });

// An OFF product seeded by scripts/e2e/seed.mjs, with EPA, DHA and ALA for the
// omega-3 group and linoleic and arachidonic acid for omega-6.
const OILY_FISH = {
	name: 'E2E Omega Fixture',
	source: 'off',
	sourceId: '0000000000024',
	amountGrams: 100,
};

/** A day in the local calendar, matching how the diary keys days. */
function day(offset = 0) {
	const d = new Date();
	d.setDate(d.getDate() + offset);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const today = () => day(0);

test('the diary nests the fatty acids under their omega total', async ({ page, request }) => {
	const date = today();
	const res = await request.post('/api/fitness/food-log', {
		data: { ...OILY_FISH, date, mealType: 'lunch' },
	});
	expect(res.ok()).toBeTruthy();
	const { _id: id } = await res.json();

	try {
		await gotoHydrated(page, `/fitness/nutrition/${date}`);
		// The details are an open section now, not a disclosure.
		await expect(page.getByRole('heading', { name: 'Details', exact: true })).toBeVisible();

		// The total heads the group… (the diary lays the details out twice, one
		// of them hidden, so the visible one is meant throughout)
		const omega3 = page.locator('.micro-row.is-group', { hasText: 'Omega-3' }).filter({ visible: true });
		await expect(omega3).toBeVisible();
		// …and the acids it sums are indented under it.
		await expect(page.locator('.micro-row.is-child', { hasText: 'EPA' }).filter({ visible: true }).first()).toBeVisible();
		await expect(page.locator('.micro-row.is-group', { hasText: 'Omega-6' }).filter({ visible: true })).toBeVisible();
	} finally {
		if (id) await request.delete(`/api/fitness/food-log/${id}`);
	}
});

test('the nutrient averages show the same section, structured the same way', async ({ page, request }) => {
	// Logged here too, and yesterday: the averages cover the last seven complete
	// days — today is left out while it is still going — and on a fresh stack
	// those hold nothing else.
	const res = await request.post('/api/fitness/food-log', {
		data: { ...OILY_FISH, date: day(-1), mealType: 'lunch' },
	});
	expect(res.ok()).toBeTruthy();
	const { _id: id } = await res.json();

	try {
		await gotoHydrated(page, '/fitness/stats/nutrients');

		await expect(page.getByRole('heading', { name: 'Fat Composition' })).toBeVisible();
		await expect(page.locator('.micro-row.is-group', { hasText: 'Omega-3' })).toBeVisible();
		await expect(page.locator('.micro-row.is-child').first()).toBeVisible();
	} finally {
		if (id) await request.delete(`/api/fitness/food-log/${id}`);
	}
});
