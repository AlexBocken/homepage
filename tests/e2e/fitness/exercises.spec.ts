import { test, expect } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// Fitness requires login (no group). Exercise catalog is a bundled data module,
// so it's populated regardless of DB state.

test.use({ storageState: storageStateFor('fitness') });

test('exercises browser filters and opens a detail', async ({ page }) => {
	await gotoHydrated(page, '/fitness/exercises');
	const rows = page.locator('a[href^="/fitness/exercises/"]');
	await expect(rows.first()).toBeVisible();
	const before = await rows.count();

	await page.getByPlaceholder(/Search exercises|Übung/i).fill('press');
	await expect.poll(() => rows.count()).toBeLessThan(before);

	await rows.first().click();
	await expect(page).toHaveURL(/\/fitness\/exercises\/[^/]+$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a merged exercise lives on under the kept id', async ({ page }) => {
	// Old links, in both languages.
	await page.goto('/fitness/exercises/pull-up-alt');
	await expect(page).toHaveURL(/\/fitness\/exercises\/pull-up$/);
	await page.goto('/fitness/uebungen/pull-up-alt');
	await expect(page).toHaveURL(/\/fitness\/uebungen\/pull-up$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Klimmzug');

	// A phone that still runs an older version sends the old id, here next to the new one.
	const set = (reps: number) => ({ reps, weight: 5, completed: true });
	const before = (await (await page.request.get('/api/fitness/exercises/pull-up/history')).json()).total;
	const saved = await page.request.post('/api/fitness/sessions', {
		data: {
			name: 'e2e merged ids',
			startTime: new Date(Date.now() - 3600_000).toISOString(),
			endTime: new Date().toISOString(),
			exercises: [
				{ exerciseId: 'pull-up', name: 'Pull-Up', sets: [set(8), set(7)] },
				{ exerciseId: 'pull-up-alt', name: 'Pull up', sets: [set(6)] }
			]
		}
	});
	expect(saved.status()).toBe(201);
	const { session } = await saved.json();
	try {
		expect(session.exercises.map((e: { exerciseId: string }) => e.exerciseId)).toEqual(['pull-up', 'pull-up']);

		for (const id of ['pull-up', 'pull-up-alt']) {
			const { history, total } = await (await page.request.get(`/api/fitness/exercises/${id}/history`)).json();
			expect(total).toBe(before + 1);
			const entry = history.find((h: { sessionId: string }) => h.sessionId === session._id);
			expect(entry.sets.map((s: { reps: number }) => s.reps)).toEqual([8, 7, 6]);
		}

		// Both entries show on the card; the same key twice would break the whole page.
		await gotoHydrated(page, '/fitness/history');
		const card = page.locator(`a[href*="${session._id}"]`).first();
		await expect(card).toBeVisible();
		await expect(card.getByText(/Pull-Up/)).toHaveCount(2);
	} finally {
		await page.request.delete(`/api/fitness/sessions/${session._id}`);
	}
});

test('history search finds renamed exercises by their old spelling', async ({ page }) => {
	const saved = await page.request.post('/api/fitness/sessions', {
		data: {
			name: 'e2e renamed',
			startTime: new Date(Date.now() - 3600_000).toISOString(),
			endTime: new Date().toISOString(),
			exercises: [{ exerciseId: 'bicep-curl-barbell', name: 'x', sets: [{ reps: 8, weight: 20, completed: true }] }]
		}
	});
	const { session } = await saved.json();
	try {
		for (const q of ['bicep curl', 'Biceps Curls', 'bizepscurl']) {
			const { sessions } = await (await page.request.get(`/api/fitness/sessions?q=${encodeURIComponent(q)}`)).json();
			expect(sessions.map((s: { _id: string }) => s._id), q).toContain(session._id);
		}
	} finally {
		await page.request.delete(`/api/fitness/sessions/${session._id}`);
	}
});
