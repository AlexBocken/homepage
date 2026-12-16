import { expect, type Page } from '@playwright/test';
import { test, SAME_ORIGIN } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';
import { deleteSession, startEmptyWorkout } from '../helpers/fitness';

// What an exercise asks for: a distance and a time, only a time, or weight and reps. The workout page once knew this
// for half of the exercises only and asked for weight and reps on the treadmill.

// A user of its own (fitness needs no group), as there is one active workout per user. One test after the other for
// the same reason.
test.use({ storageState: storageStateFor('tasks') });
test.describe.configure({ mode: 'serial' });

async function addExercise(page: Page, name: string) {
	await startEmptyWorkout(page);
	await page.getByRole('button', { name: /ADD EXERCISE/i }).first().click();
	await page.getByPlaceholder(/Search exercises/i).fill(name);
	// By name: the list is still the unfiltered one for a moment.
	await page.locator('.exercise-item', { hasText: name }).first().click();
	await expect(page.locator('.set-table')).toBeVisible();
}

const asked = (page: Page) => page.locator('.set-table th.col-metric');
const inputs = (page: Page) => page.locator('.set-table td.col-metric input');
const saved = (page: Page) => page.locator('.sets-table');

async function finishAndView(page: Page): Promise<string> {
	await page.getByRole('button', { name: /^FINISH$/i }).click();
	await expect(page.getByRole('heading', { name: 'Workout Complete' })).toBeVisible();
	await page.getByRole('button', { name: /VIEW WORKOUT/i }).click();
	await expect(page).toHaveURL(/\/fitness\/history\/(?:[a-z0-9-]+-)?[a-f0-9]{24}$/);
	return page.url();
}

test('a run on the treadmill is logged with distance and time', async ({ page }) => {
	await addExercise(page, 'Running (Treadmill)');
	await expect(asked(page)).toHaveText(['KM', 'MIN']);
	await inputs(page).nth(0).fill('5');
	await inputs(page).nth(1).fill('30');
	await page.getByRole('button', { name: 'Mark set complete' }).click();

	const url = await finishAndView(page);
	await expect(saved(page).locator('th')).toContainText(['KM', 'MIN']);
	await expect(saved(page).locator('td')).toContainText(['1', '5', '30']);

	await gotoHydrated(page, '/fitness/history');
	const card = page.locator(`a[href*="${url.match(/[a-f0-9]{24}$/)![0]}"]`).first();
	await expect(card).toContainText('5 km · 30 min');

	await gotoHydrated(page, '/fitness/exercises/run-on-treadmill');
	await page.getByRole('button', { name: 'Records' }).click();
	await expect(page.getByText('Longest Distance')).toBeVisible();
	await deleteSession(page, url);
});

test('a wall sit is held for a time, and the set is done when it is up', async ({ page }) => {
	await addExercise(page, 'Wall Sit');
	await expect(asked(page)).toHaveText(['SEC']);
	await inputs(page).first().fill('2');
	await page.getByRole('button', { name: 'Start hold timer' }).click();
	await expect(page.locator('.set-table .check-btn.checked')).toBeVisible();

	const url = await finishAndView(page);
	await expect(saved(page).locator('th', { hasText: 'TIME' })).toBeVisible();
	await expect(saved(page).getByRole('cell', { name: '2 s' })).toBeVisible();
	await deleteSession(page, url);
});

test('burpees are counted, although they are cardio', async ({ page }) => {
	await addExercise(page, 'Burpee');
	await expect(asked(page)).toHaveText(['KG', 'REPS']);
	await inputs(page).nth(1).fill('12');
	await page.getByRole('button', { name: 'Mark set complete' }).click();

	const url = await finishAndView(page);
	await expect(saved(page).locator('th')).toContainText(['KG', 'REPS']);
	await expect(saved(page).getByRole('cell', { name: '12', exact: true })).toBeVisible();
	await deleteSession(page, url);
});

test('a treadmill run with weight and reps from an older version is accepted and stays readable', async ({ page }) => {
	const res = await page.request.post('/api/fitness/sessions', {
		headers: SAME_ORIGIN,
		data: {
			name: 'E2E Old Shape',
			startTime: new Date(Date.now() - 3600_000).toISOString(),
			endTime: new Date().toISOString(),
			exercises: [{ exerciseId: 'run-on-treadmill', name: 'Running (Treadmill)', sets: [{ weight: 5, reps: 20, completed: true }] }]
		}
	});
	expect(res.status()).toBe(201);
	const { session } = await res.json();
	try {
		expect(session.totalVolume).toBe(100);
		await gotoHydrated(page, `/fitness/history/${session._id}`);
		await expect(saved(page).locator('th')).toContainText(['KG', 'REPS']);
		await expect(saved(page).locator('td')).toContainText(['1', '5', '20']);

		// Next to the columns for distance and time, the values of last time need their units.
		await addExercise(page, 'Running (Treadmill)');
		await expect(page.locator('.set-table td.col-prev')).toHaveText('5 kg × 20');
		await page.getByRole('button', { name: /CANCEL WORKOUT/i }).click();
		await page.locator('button.confirm-btn.confirm').click();
		await expect(page).toHaveURL(/\/fitness\/workout$/);
	} finally {
		await page.request.delete(`/api/fitness/sessions/${session._id}`, { headers: SAME_ORIGIN });
	}
});
