import type { Page, Response } from '@playwright/test';
import { APP, expect, ORIGIN, test, type Phone } from './phone';

// GPS workouts in the real app: what only the phone can show. The service's own
// logic is covered by the Kotlin tests (src-tauri/android-tests).

const km = async (page: Page) => Number(await page.locator('.gps-stat-value').first().textContent());

async function openGpsSetup(phone: Phone, page: Page) {
	await phone.goto(page, '/fitness/workout');
	// Opens by itself for someone without templates
	const library = page.locator('button.close-btn[aria-label="Close"]');
	await library.waitFor({ timeout: 4_000 }).then(() => library.click(), () => {});
	phone.place();
	await page.getByRole('button', { name: /GPS Workout/i }).click();
	await page.waitForURL(/\/workout\/active/, { waitUntil: 'commit' });
}

async function startRun(phone: Phone): Promise<Page> {
	const page = await phone.reset('fitness');
	await openGpsSetup(phone, page);
	await page.locator('.gps-start-btn').click();
	await expect.poll(async () => { const s = await phone.session(page); return s.tracking && !s.prestart; }).toBe(true);
	return page;
}

const isSave = (r: Response) => r.url() === `${ORIGIN}/api/fitness/sessions` && r.request().method() === 'POST';

/** Finish and return the saved run; deletes it again. */
async function finish(page: Page, api: import('@playwright/test').APIRequestContext) {
	const saved = page.waitForResponse(isSave);
	await page.locator('.gps-overlay-finish').click();
	expect((await saved).status()).toBe(201);
	const { sessions } = await (await api.get('/api/fitness/sessions?limit=1')).json();
	const { session } = await (await api.get(`/api/fitness/sessions/${sessions[0]._id}`)).json();
	expect((await api.delete(`/api/fitness/sessions/${session._id}`)).ok()).toBe(true);
	return session.exercises[0] as { totalDistance: number; gpsTrack: { gap?: boolean }[] };
}

/** Back in after the process was replaced: on the workout, following the recording. */
async function reopen(phone: Phone): Promise<Page> {
	const page = await phone.open();
	await phone.goto(page, '/fitness/workout/active');
	await expect(page.locator('.gps-overlay-finish')).toBeVisible();
	return page;
}

test('a run: page, notification and saved workout agree', async ({ phone, api }) => {
	const page = await startRun(phone);
	await phone.walk(10);
	const { totalDistanceKm } = await phone.session(page);
	expect(totalDistanceKm).toBeGreaterThan(0.3);
	await expect.poll(() => km(page)).toBeCloseTo(totalDistanceKm, 1);
	expect(phone.notifications().join('\n')).toContain(`${totalDistanceKm.toFixed(2)} km`);

	const run = await finish(page, api);
	expect(run.totalDistance).toBeCloseTo(totalDistanceKm, 1);
	await expect.poll(() => phone.notifications().filter((n) => n.includes('Tracking GPS'))).toEqual([]);
});

test('the app is killed mid-run: tracking goes on by itself and nothing is lost', async ({ phone, api }) => {
	let page = await startRun(phone);
	await phone.walk(5);
	const before = phone.pointsOnDisk();
	const pid = phone.pid()!;
	phone.shell('run-as', APP, 'kill', '-9', pid);

	// Nobody opens the app; Android brings the service back.
	await expect.poll(() => phone.pid(), { timeout: 30_000 }).not.toBe(pid);
	await expect.poll(() => phone.pid(), { timeout: 30_000 }).not.toBeNull();
	await phone.walk(5);
	expect(phone.pointsOnDisk()).toBeGreaterThan(before + 1);

	page = await reopen(phone);
	const at = await km(page);
	await phone.walk(4);
	await expect.poll(() => km(page)).toBeGreaterThan(at + 0.08);
	const { totalDistanceKm } = await phone.session(page);
	const run = await finish(page, api);
	expect(run.totalDistance).toBeCloseTo(totalDistanceKm, 1);
	expect(run.gpsTrack.filter((p) => p.gap)).toHaveLength(1);
});

test('back on the start page during a run leaves the app running', async ({ phone, api }) => {
	const page = await startRun(phone);
	await phone.walk(3);
	const pid = phone.pid();
	// Back to the first page of the app, and then once more.
	for (let i = 0; i < 12 && phone.shell('dumpsys', 'activity', 'activities').match(/topResumedActivity=.*org\.bocken\.app/); i++) {
		phone.shell('input', 'keyevent', 'KEYCODE_BACK');
		await new Promise((r) => setTimeout(r, 700));
	}
	const points = phone.pointsOnDisk();
	await phone.walk(4);
	expect(phone.pid()).toBe(pid);
	expect(phone.pointsOnDisk()).toBeGreaterThan(points + 1);

	const again = await reopen(phone);
	expect((await finish(again, api)).gpsTrack.filter((p) => p.gap)).toHaveLength(0);
	void page;
});

test('screen off and power saving: points keep coming', async ({ phone, api }) => {
	const page = await startRun(phone);
	await phone.walk(3);
	try {
		phone.shell('dumpsys', 'battery', 'unplug');
		phone.shell('input', 'keyevent', 'KEYCODE_SLEEP');
		phone.shell('dumpsys', 'deviceidle', 'force-idle');
		const before = phone.pointsOnDisk();
		await phone.walk(8);
		expect(phone.pointsOnDisk()).toBeGreaterThanOrEqual(before + 6);
	} finally {
		phone.shell('dumpsys', 'deviceidle', 'unforce');
		phone.shell('dumpsys', 'battery', 'reset');
		phone.shell('input', 'keyevent', 'KEYCODE_WAKEUP');
	}
	// The page catches up with what it slept through.
	const { totalDistanceKm } = await phone.session(page);
	expect(totalDistanceKm).toBeGreaterThan(0.3);
	await expect.poll(() => km(page), { timeout: 15_000 }).toBeCloseTo(totalDistanceKm, 1);
	await finish(page, api);
});

test('a new text size during a run neither stops it nor doubles the page', async ({ phone, api }) => {
	const page = await startRun(phone);
	await phone.walk(2);
	try {
		phone.shell('settings', 'put', 'system', 'font_scale', '1.3');
		phone.shell('wm', 'density', '360');
		await phone.walk(3);
		const socket = phone.shell('cat', '/proc/net/unix').match(/webview_devtools_remote_\d+/)![0];
		phone.adb('forward', 'tcp:9334', `localabstract:${socket}`);
		const targets = (await (await fetch('http://localhost:9334/json')).json()) as { type: string }[];
		expect(targets.filter((t) => t.type === 'page')).toHaveLength(1);
		const { totalDistanceKm } = await phone.session(page);
		await expect.poll(() => km(page)).toBeCloseTo(totalDistanceKm, 1);
	} finally {
		phone.adb('forward', '--remove-all');
		phone.shell('settings', 'put', 'system', 'font_scale', '1.0');
		phone.shell('wm', 'density', 'reset');
	}
	await finish(page, api);
});

test('finished without a server: the run waits and is uploaded once', async ({ phone, api }) => {
	const ids = async () => ((await (await api.get('/api/fitness/sessions?limit=50')).json()).sessions as { _id: string }[]).map((s) => s._id);
	const before = await ids();
	const page = await startRun(phone);
	await phone.walk(4);
	phone.serverReachable(false);
	await page.locator('.gps-overlay-finish').click();
	await expect(page.getByRole('heading', { name: 'Workout Complete' })).toBeVisible();
	const added = async () => (await ids()).filter((id) => !before.includes(id));
	expect(await added()).toEqual([]);

	phone.serverReachable(true);
	await phone.goto(page, '/fitness/history');
	await expect.poll(async () => (await added()).length, { timeout: 30_000 }).toBe(1);
	await phone.goto(page, '/fitness/history');
	await page.waitForTimeout(3_000);
	const saved = await added();
	for (const id of saved) await api.delete(`/api/fitness/sessions/${id}`);
	expect(saved).toHaveLength(1);
});

test('without access to the location it says so', async ({ phone }) => {
	const page = await phone.reset('fitness');
	for (const p of ['ACCESS_BACKGROUND_LOCATION', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION']) {
		phone.shell('pm', 'revoke', APP, `android.permission.${p}`);
		// Denied for good, so that Android doesn't ask again.
		phone.shell('pm', 'set-permission-flags', APP, `android.permission.${p}`, 'user-set', 'user-fixed');
	}
	// Revoking ends the app, but not at once.
	void page;
	phone.shell('am', 'force-stop', APP);
	const again = await phone.open();
	await openGpsSetup(phone, again);
	await again.locator('.gps-start-btn').click();
	await expect(again.getByText(/access to your location/i)).toBeVisible();
	await expect(again.locator('.gps-start-btn')).toBeEnabled();
});

test('a set ticked off in the notification counts in the app', async ({ phone }) => {
	const page = await phone.reset('fitness');
	await phone.goto(page, '/fitness/workout');
	const library = page.locator('button.close-btn[aria-label="Close"]');
	await library.waitFor({ timeout: 4_000 }).then(() => library.click(), () => {});
	await page.getByRole('button', { name: /Empty Workout/i }).click();
	await page.getByRole('button', { name: /ADD EXERCISE/i }).first().click();
	await page.getByPlaceholder(/Search exercises/i).fill('Squat (Barbell)');
	await page.locator('.exercise-item', { hasText: 'Squat (Barbell)' }).first().click();
	await page.locator('input[placeholder="0"]').nth(0).fill('60');
	await page.locator('input[placeholder="0"]').nth(1).fill('8');
	await expect.poll(() => phone.notifications().join('\n')).toContain('Squat');
	await expect(page.locator('tr.completed')).toHaveCount(0);

	phone.shell('input', 'keyevent', 'KEYCODE_HOME');
	await phone.pressInNotification('Complete set');
	await expect.poll(() => phone.notifications().join('\n')).toMatch(/Rest|All sets done/);
	phone.closeNotifications();
	const back = await phone.open();
	await expect(back.locator('tr.completed')).toHaveCount(1);
});

/** Android 17 silences background sound without telling the app. With this switch its
 *  strictest rules hold, and what it silences is in the log. */
async function withStrictAudio(phone: Phone, run: (silenced: () => string[]) => Promise<void>) {
	phone.shell('cmd', 'audio', 'set-enable-hardening', 'enable');
	try {
		await run(() => phone.shell('logcat', '-d').split('\n').filter((l) => /AudioHardening/.test(l) && l.includes(APP)));
	} finally {
		phone.wake();
		phone.shell('cmd', 'audio', 'set-enable-hardening', 'disable');
	}
}

test('splits are spoken with the screen off, and the summary at the end', async ({ phone, api }) => {
	const page = await startRun(phone);
	await withStrictAudio(phone, async (silenced) => {
		expect(await page.evaluate(() => (window as any).AndroidBridge.hasTtsEngine()), 'a speech engine on the phone').toBe(true);
		// The same run again, with a split every 100 m
		await page.evaluate(() => {
			const bridge = (window as any).AndroidBridge;
			bridge.stopLocationService();
			bridge.startLocationService(JSON.stringify({ enabled: true, triggerType: 'distance', triggerValue: 0.1, metrics: ['totalDistance'], language: 'en', audioDuck: true }), false);
		});
		phone.shell('input', 'keyevent', 'KEYCODE_SLEEP');
		await phone.walk(9);
		expect(phone.shell('logcat', '-d')).toMatch(/speakWithConfig\(workout_announcement\) result=0/);
		expect(silenced()).toEqual([]);

		phone.wake();
		await finish(page, api);
		// Phone back in the pocket while it is still speaking
		phone.shell('input', 'keyevent', 'KEYCODE_SLEEP');
		await page.waitForTimeout(9_000);
		expect(phone.shell('logcat', '-d')).toContain('Finish summary');
		expect(silenced()).toEqual([]);
	});
});

test('the end of a rest is heard with the screen off', async ({ phone }) => {
	const page = await phone.reset('fitness');
	await withStrictAudio(phone, async (silenced) => {
		await page.evaluate(() => {
			const set = (i: number) => ({ exerciseIdx: 0, setIdx: i, exerciseName: 'Squat', setLabel: `Set ${i + 1} of 2`, weight: 60, reps: 8, isDuration: false, holdSecs: 0, restSecs: 8 });
			const bridge = (window as any).AndroidBridge;
			bridge.startWorkoutService(JSON.stringify({ sets: [set(0), set(1)] }));
			bridge.startWorkoutRest(String(Date.now() + 8_000), 8);
		});
		await expect.poll(() => phone.notifications().join('\n')).toContain('Rest');
		phone.shell('input', 'keyevent', 'KEYCODE_SLEEP');
		await expect.poll(() => phone.notifications().join('\n'), { timeout: 20_000 }).not.toContain('Rest |');
		await page.waitForTimeout(1_500);
		expect(silenced()).toEqual([]);
		phone.wake();
		await page.evaluate(() => (window as any).AndroidBridge.stopWorkoutService());
	});
});
