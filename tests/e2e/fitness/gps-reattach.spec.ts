import { expect, type Page } from '@playwright/test';
import { test } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';
import { installFakeApp, fakeRun, fakeState, POINTS } from '../helpers/fakeGps';

/**
 * A GPS workout outlives the page that was showing it.
 *
 * The native service owns the route; the page is a view that re-attaches. That is what
 * keeps a run alive through a reload, a swipe from recents or a killed process — and it
 * is all page-side logic from the moment native answers, so a fake `AndroidBridge` is
 * enough to drive it. The fake keeps its state in sessionStorage, which survives
 * `page.reload()` the way the real service survives the WebView.
 *
 * Before this, a reload left the page believing nothing was tracking: it restarted the
 * service (zeroing the run) and "Finish" threw the workout away as having no track.
 */

test.use({ storageState: storageStateFor('fitness'), serviceWorkers: 'block' });

const distance = (page: Page) => page.locator('.gps-workout-stats .gps-stat-value').first();

test('a reload mid-run keeps the route, and finishing saves all of it', async ({ page, request }) => {
	let sessionId: string | null = null;
	await installFakeApp(page, { seedWorkout: true, paused: false });
	try {
		await gotoHydrated(page, '/fitness/workout/active');

		// Straight to the running view — not the pre-start screen, which is where a
		// tracker that fails to re-attach ends up.
		await expect(distance(page)).toBeVisible();
		await expect(page.locator('.gps-start-btn')).toHaveCount(0);
		const before = (await distance(page).textContent())?.trim();
		expect(Number(before)).toBeGreaterThan(0.8);

		await page.reload();
		await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});

		await expect(distance(page)).toBeVisible();
		await expect(distance(page)).toHaveText(before!);
		await expect(page.locator('.gps-start-btn')).toHaveCount(0);

		// Re-attaching must never restart the service: that is what zeroed the run.
		const state = await fakeState(page);
		expect(state.starts).toBe(0);
		expect(state.points).toHaveLength(POINTS);

		const posted = page.waitForResponse(
			(r) => r.url().endsWith('/api/fitness/sessions') && r.request().method() === 'POST'
		);
		await page.locator('.gps-overlay-finish').click();
		const res = await posted;
		expect(res.status()).toBe(201);
		sessionId = (await res.json()).session._id;

		const body = res.request().postDataJSON();
		expect(body.exercises).toHaveLength(1);
		expect(body.exercises[0].exerciseId).toBe('running');
		expect(body.exercises[0].gpsTrack).toHaveLength(POINTS);
		expect(body.exercises[0].totalDistance).toBeGreaterThan(0.8);
	} finally {
		if (sessionId) await request.delete(`/api/fitness/sessions/${sessionId}`);
		await request.delete('/api/fitness/workout/active');
	}
});

for (const paused of [false, true]) {
	test(`after an empty battery the run is still ${paused ? 'paused' : 'running'}, whatever the page last saved`, async ({ page, request }) => {
		await installFakeApp(page, { seedWorkout: true, paused, staleCopy: true });
		try {
			await gotoHydrated(page, '/fitness/workout/active');
			await expect(distance(page)).toBeVisible();
			const icon = page.locator('.gps-overlay-pause svg');
			await expect(icon).toHaveClass(paused ? /play/ : /pause/);
			// Ten minutes since the start, not since this page was opened
			if (!paused) await expect(page.locator('.gps-workout-stats')).toContainText(/10:\d\d/);
			expect((await fakeState(page)).paused).toBe(paused);

			// And so it is for the server, and after a reload
			await expect.poll(async () => (await (await request.get('/api/fitness/workout/active')).json()).workout?.paused).toBe(paused);
			await page.reload();
			await expect(icon).toHaveClass(paused ? /play/ : /pause/);
			expect((await fakeState(page)).paused).toBe(paused);
		} finally {
			await request.delete('/api/fitness/workout/active');
		}
	});
}

test('a run started without a connection goes on, though the server has it paused', async ({ page, request }) => {
	// The server last heard of it on the setup screen; the page's own copy is older still.
	const res = await request.put('/api/fitness/workout/active', {
		data: { name: 'E2E GPS Run', mode: 'gps', activityType: 'running', exercises: [], paused: true, elapsed: 0, savedAt: Date.now() - 9 * 60_000 }
	});
	expect(res.ok()).toBe(true);
	await installFakeApp(page, { seedWorkout: true, paused: false, staleCopy: true });
	try {
		await gotoHydrated(page, '/fitness/workout/active');
		await expect.poll(async () => (await (await request.get('/api/fitness/workout/active')).json()).workout?.paused).toBe(false);
		await expect(page.locator('.gps-overlay-pause svg')).toHaveClass(/pause/);
		expect((await fakeState(page)).paused).toBe(false);
	} finally {
		await request.delete('/api/fitness/workout/active');
	}
});

test('the distance keeps growing after a reload and after moving between pages', async ({ page, request }) => {
	await installFakeApp(page, { seedWorkout: true, paused: false });
	const km = async () => Number((await distance(page).textContent())?.trim());
	try {
		await gotoHydrated(page, '/fitness/workout/active');
		for (const [move, expected] of [
			[async () => {}, 1.45],
			[async () => void (await page.reload()), 1.95],
			// Through another page of the section, without loading the app anew
			[async () => {
				await page.locator('a[href$="/fitness/stats"]').first().click();
				await page.waitForURL(/\/fitness\/stats/);
				await page.goBack();
			}, 2.45]
		] as const) {
			await move();
			await expect(distance(page)).toBeVisible();
			await fakeRun(page, 10);
			await expect.poll(km).toBeCloseTo(expected, 1);
		}
	} finally {
		await request.delete('/api/fitness/workout/active');
	}
});

test('a recording with no workout is offered back, not left running unseen', async ({ page, request }) => {
	// Paused, so the recovered run shows its discard button without another step.
	await installFakeApp(page, { seedWorkout: false, paused: true });
	try {
		await gotoHydrated(page, '/fitness/workout');

		// The themed confirm dialog: "Recover" is the confirming action.
		await page.locator('button.confirm-btn.confirm').click();

		await expect(page).toHaveURL(/\/fitness\/workout\/active$/);
		await expect(distance(page)).toBeVisible();
		expect(Number((await distance(page).textContent())?.trim())).toBeGreaterThan(0.8);
		expect((await fakeState(page)).starts).toBe(0);

		// Clean up through the UI: discard the recovered run.
		await page.locator('.gps-overlay-cancel').click();
		await expect(page).toHaveURL(/\/fitness\/workout$/);
		expect((await fakeState(page)).tracking).toBe(false);
	} finally {
		await request.delete('/api/fitness/workout/active');
	}
});

test('declining the recovery asks once more before deleting the route', async ({ page, request }) => {
	await installFakeApp(page, { seedWorkout: false, paused: true });
	try {
		await gotoHydrated(page, '/fitness/workout');

		// First dialog: "Discard" is the cancelling action…
		await page.locator('button.confirm-btn.cancel').click();
		// …which only leads to a second, destructive confirmation. The route is still there.
		await expect(page.locator('button.confirm-btn.confirm')).toBeVisible();
		expect((await fakeState(page)).points).toHaveLength(POINTS);

		await page.locator('button.confirm-btn.confirm').click();
		await expect.poll(async () => (await fakeState(page)).points.length).toBe(0);
		expect((await fakeState(page)).tracking).toBe(false);
	} finally {
		await request.delete('/api/fitness/workout/active');
	}
});

test('a ride during a pause is in neither the live distance nor the saved run', async ({ page, request }) => {
	let sessionId: string | null = null;
	await installFakeApp(page, { seedWorkout: true, paused: false, pauseGap: true });
	try {
		await gotoHydrated(page, '/fitness/workout/active');
		await expect(distance(page)).toBeVisible();
		// 18 steps of 50 m: the one across the pause is missing, and so are the 5 km.
		expect(Number((await distance(page).textContent())?.trim())).toBeCloseTo(0.9, 1);

		const posted = page.waitForResponse(
			(r) => r.url().endsWith('/api/fitness/sessions') && r.request().method() === 'POST'
		);
		await page.locator('.gps-overlay-finish').click();
		sessionId = (await (await posted).json()).session._id;

		const { session } = await (await request.get(`/api/fitness/sessions/${sessionId}`)).json();
		const run = session.exercises[0];
		expect(run.totalDistance).toBeCloseTo(0.9, 1);
		expect(session.bestEfforts ?? []).toEqual([]); // not a kilometre in seconds
		expect(run.gpsTrack).toHaveLength(POINTS);
		expect(run.gpsTrack.filter((p: { gap?: boolean }) => p.gap)).toHaveLength(1);

		// Working it out again from the stored track must not bring the ride back.
		const again = await request.post(`/api/fitness/sessions/${sessionId}/recalculate`);
		expect(again.ok()).toBe(true);
		const after = (await (await request.get(`/api/fitness/sessions/${sessionId}`)).json()).session;
		expect(after.exercises[0].totalDistance).toBeCloseTo(0.9, 1);
	} finally {
		if (sessionId) await request.delete(`/api/fitness/sessions/${sessionId}`);
		await request.delete('/api/fitness/workout/active');
	}
});

test('a paused strength workout keeps the whole route of its run', async ({ page, request }) => {
	let sessionId: string | null = null;
	await installFakeApp(page, { seedWorkout: true, paused: false, strength: true });
	try {
		await gotoHydrated(page, '/fitness/workout/active');
		const posted = page.waitForResponse(
			(r) => r.url().endsWith('/api/fitness/sessions') && r.request().method() === 'POST'
		);
		await page.getByRole('button', { name: /^FINISH$/i }).click();
		const res = await posted;
		expect(res.status()).toBe(201);
		sessionId = (await res.json()).session._id;
		const run = res.request().postDataJSON().exercises[0];
		expect(run.gpsTrack).toHaveLength(POINTS);
		expect(run.totalDistance).toBeGreaterThan(0.8);
	} finally {
		if (sessionId) await request.delete(`/api/fitness/sessions/${sessionId}`);
		await request.delete('/api/fitness/workout/active');
	}
});
