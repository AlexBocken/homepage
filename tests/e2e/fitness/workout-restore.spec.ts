import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { test } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

/**
 * Which copy of a running workout counts when the page opens: its own in localStorage
 * or the server's. Browsers write localStorage to disk late, so after an empty battery
 * the own copy can be from before the last sets.
 */

test.use({ storageState: storageStateFor('fitness'), serviceWorkers: 'block' });

const ACTIVE = '/api/fitness/workout/active';

/** Three sets of squats, the first `done` of them ticked off. */
const workout = (done: number, savedAt: number) => ({
	name: 'E2E Restore', notes: '', mode: 'manual', activityType: null, templateId: null,
	exercises: [{
		exerciseId: 'squat-barbell', restTime: 60,
		sets: [1, 2, 3].map((n) => ({ reps: 5, weight: 100, rpe: null, distance: null, duration: null, completed: n <= done }))
	}],
	paused: false, elapsed: 60, savedAt,
	restStartedAt: null, restTotal: 0, restExerciseIdx: -1, restSetIdx: -1
});

/** `savedSecondsAgo`, and the server version the page last heard of. */
async function openWith(page: Page, own: { done: number; savedSecondsAgo: number; version: number }) {
	const startedAt = Date.now() - 600_000;
	await page.addInitScript(({ copy, version }) => {
		if (sessionStorage.getItem('e2e_seeded')) return; // a reload keeps what is there
		sessionStorage.setItem('e2e_seeded', '1');
		localStorage.setItem('fitness-active-workout', JSON.stringify(copy));
		localStorage.setItem('workout_sync_version', String(version));
	}, { copy: { ...workout(own.done, Date.now() - own.savedSecondsAgo * 1000), active: true, startedAt }, version: own.version });
	await gotoHydrated(page, '/fitness/workout/active');
	return startedAt;
}

/** The server's copy: `done` sets as of ten seconds ago, in version 2. */
async function serverHas(request: APIRequestContext, done: number) {
	await request.delete(ACTIVE);
	for (const n of [0, done]) {
		const res = await request.put(ACTIVE, { data: workout(n, Date.now() - 10_000) });
		expect(res.ok()).toBe(true);
	}
}
const setsOnServer = async (request: APIRequestContext) =>
	((await (await request.get(ACTIVE)).json()).workout.exercises[0].sets as { completed: boolean }[]).filter((s) => s.completed).length;

test.afterEach(async ({ request }) => {
	await request.delete(ACTIVE);
});

test('sets that only reached the server are still there after an empty battery', async ({ page, request }) => {
	await serverHas(request, 2);
	const startedAt = await openWith(page, { done: 0, savedSecondsAgo: 40, version: 1 });
	await expect(page.locator('tr.completed')).toHaveCount(2);

	// Nor does the page take them back later, or forget when the workout began
	await page.reload();
	await expect(page.locator('tr.completed')).toHaveCount(2);
	expect(await setsOnServer(request)).toBe(2);
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fitness-active-workout')!).startedAt)).toBe(startedAt);
});

test('sets ticked off without a connection are sent up', async ({ page, request }) => {
	await serverHas(request, 1);
	await openWith(page, { done: 3, savedSecondsAgo: 2, version: 2 });
	await expect.poll(() => setsOnServer(request)).toBe(3);
	await expect(page.locator('tr.completed')).toHaveCount(3);
});

test('a set ticked off just before a reload counts, though the server never answered', async ({ page, request }) => {
	await serverHas(request, 1);
	await openWith(page, { done: 2, savedSecondsAgo: 1, version: 1 });
	await expect.poll(() => setsOnServer(request)).toBe(2);
	await expect(page.locator('tr.completed')).toHaveCount(2);
});
