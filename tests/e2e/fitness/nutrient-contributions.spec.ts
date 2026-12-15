import { expect } from '@playwright/test';
import { test } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

test.use({ storageState: storageStateFor('fitness') });

/**
 * The contribution breakdown needs a food log to break down, and nothing is seeded
 * for it, so each test owns its entries and removes them again. The foods are OFF
 * products seeded by scripts/e2e/seed.mjs: per 100 g, 9000 µg of vitamin A at
 * 100 kcal, 20000 µg at 50 kcal and 25000 µg at 900 kcal. Values are chosen so
 * the ranking is unambiguous: the liver-like fixture dominates by amount while the
 * lean concentrated one wins per calorie, which is exactly the disagreement the sort
 * toggle exists to show. The oily fixture is the richest of the three per gram and
 * the poorest per calorie, so it pins the ordering to energy rather than weight.
 */
const RICH = {
	name: 'E2E Vitamin A Fixture',
	source: 'off',
	sourceId: '0000000000031',
	amountGrams: 100,
};

const CONCENTRATED = {
	name: 'E2E Concentrated Fixture',
	source: 'off',
	sourceId: '0000000000048',
	amountGrams: 2,
};

const OILY = {
	name: 'E2E Oily Fixture',
	source: 'off',
	sourceId: '0000000000055',
	amountGrams: 1,
};

/** Today in the local calendar, matching how the diary keys days. */
function today() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('nutrient contributions rank foods and can be re-sorted by concentration', async ({ page, request }) => {
	const date = today();
	const created: string[] = [];

	for (const food of [RICH, CONCENTRATED, OILY]) {
		const res = await request.post('/api/fitness/food-log', {
			data: { ...food, date, mealType: 'lunch' },
		});
		expect(res.ok()).toBeTruthy();
		const body = await res.json();
		created.push(body._id ?? body.id);
	}

	try {
		await gotoHydrated(page, `/fitness/nutrition/nutrient/vitaminA?date=${date}`);

		// Both foods reported the nutrient, so both are listed.
		await expect(page.locator('.rows').getByText(RICH.name)).toBeVisible();
		await expect(page.locator('.rows').getByText(CONCENTRATED.name)).toBeVisible();

		// By amount, 100 g at 9000 beats 2 g at 20000.
		const byAmount = page.locator('.rows li').first();
		await expect(byAmount).toContainText(RICH.name);

		// Switching to concentration flips the order: 20000 mcg at 50 kcal per 100 g
		// beats 9000 at 100 kcal, and the oily fixture's 25000 at 900 kcal comes last
		// despite being the richest by weight.
		await page.getByRole('link', { name: /By concentration|Nach Gehalt/i }).click();
		await expect(page).toHaveURL(/by=per100kcal/);
		const rows = page.locator('.rows li');
		await expect(rows.first()).toContainText(CONCENTRATED.name);
		await expect(rows.nth(1)).toContainText(RICH.name);
		await expect(rows.nth(2)).toContainText(OILY.name);
		await expect(rows.first()).toContainText('/100 kcal');
	} finally {
		for (const id of created) {
			if (id) await request.delete(`/api/fitness/food-log/${id}`);
		}
	}
});

test('a nutrient row in the diary links through to its breakdown', async ({ page, request }) => {
	const date = today();
	const res = await request.post('/api/fitness/food-log', {
		data: { ...RICH, date, mealType: 'lunch' },
	});
	expect(res.ok()).toBeTruthy();
	const { _id: id } = await res.json();

	try {
		await gotoHydrated(page, `/fitness/nutrition/${date}`);

		// The breakdown is reached from the details section.
		await expect(page.getByRole('heading', { name: 'Details', exact: true })).toBeVisible();

		await page.getByRole('link', { name: /Vitamin A/i }).filter({ visible: true }).first().click();
		await expect(page).toHaveURL(/\/nutrient\/vitaminA/);
		await expect(page.locator('.rows').getByText(RICH.name)).toBeVisible();
	} finally {
		if (id) await request.delete(`/api/fitness/food-log/${id}`);
	}
});

test('an unknown nutrient key is rejected rather than rendered', async ({ request }) => {
	// The key reaches a plain-object lookup, so prototype keys must 404 too.
	for (const key of ['notANutrient', '__proto__', 'constructor']) {
		const res = await request.get(`/fitness/nutrition/nutrient/${key}`);
		expect(res.status(), `key ${key}`).toBe(404);
	}
});
