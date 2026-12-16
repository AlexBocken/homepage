import type { Page } from '@playwright/test';

/**
 * A fake native app for GPS workouts: `window.__TAURI__` plus an `AndroidBridge`
 * whose location service already holds a 20-point run. It keeps its state in
 * sessionStorage, which survives `page.reload()` the way the real service
 * survives the WebView. With `seedWorkout` a GPS running workout is already in
 * progress in localStorage, so /fitness/workout/active opens straight on it.
 */

/** How many fixes the fake service holds. */
export const POINTS = 20;

/** `pauseGap`: halfway the run was paused for a 5 km ride, marked as the app does. */
export type FakeOptions = {
	seedWorkout: boolean;
	paused: boolean;
	pauseGap?: boolean;
	/** Instead of a GPS workout: a strength workout that includes the run. It began with
	 *  the recording ten minutes ago and was paused for five of them. */
	strength?: boolean;
	/** The page's copy of the workout is from before the last pause or start, as after an
	 *  empty battery: it says the opposite of `paused`. */
	staleCopy?: boolean;
};

export async function installFakeApp(page: Page, opts: FakeOptions) {
	await page.addInitScript(
		({ count, seedWorkout, paused, pauseGap, strength, staleCopy }) => {
			const KEY = 'e2e_fake_gps';
			const read = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
			const write = (s: unknown) => sessionStorage.setItem(KEY, JSON.stringify(s));

			// First document of the test only — a reload must find what it left behind.
			if (!read()) {
				const start = Date.now() - 10 * 60_000;
				const points = Array.from({ length: count }, (_, i) => ({
					lat: 47.0 + i * 0.00045, // ~50 m apart, heading north
					lng: 8.0,
					altitude: 500,
					speed: 3.3,
					timestamp: start + i * 15_000,
				}));
				if (pauseGap) {
					const half = count / 2;
					for (let i = half; i < count; i++) points[i].lat += 0.045;
					Object.assign(points[half], { gap: true });
					const ride = { ...points[half], lat: points[half].lat - 0.02, timestamp: points[half].timestamp - 5000, paused: true };
					delete (ride as any).gap;
					points.splice(half, 0, ride);
				}
				write({ tracking: true, paused, startTimeMs: start, points, starts: 0, resumes: 0 });
				if (seedWorkout) {
					localStorage.setItem(
						'fitness-active-workout',
						JSON.stringify({
							active: true,
							paused,
							mode: 'gps',
							activityType: 'running',
							name: 'E2E GPS Run',
							notes: '',
							templateId: null,
							intervalTemplateId: null,
							exercises: [],
							elapsed: 600,
							savedAt: Date.now(),
							restStartedAt: null,
							restTotal: 0,
							restExerciseIdx: -1,
							restSetIdx: -1,
							// Saved on the setup screen, a moment before the start
							...(staleCopy && { paused: !paused }),
							...(staleCopy && !paused && { elapsed: 0, savedAt: start - 5000 }),
							...(strength && {
								mode: 'manual',
								activityType: null,
								name: 'E2E Strength',
								startedAt: start,
								elapsed: 300,
								exercises: [{ exerciseId: 'running', sets: [{ reps: null, weight: null, rpe: null, distance: 1, duration: 5, completed: true }], restTime: 60 }],
							}),
						})
					);
				}
			}

			const patch = (fn: (s: any) => void) => {
				const s = read();
				fn(s);
				write(s);
			};

			(window as any).__TAURI__ = {};
			(window as any).AndroidBridge = {
				// GPS — the durable-session surface
				getSessionState: () => {
					const s = read();
					return JSON.stringify({
						tracking: s.tracking,
						recoverable: false,
						prestart: false,
						paused: s.paused,
						sessionId: String(s.startTimeMs),
						startTimeMs: s.startTimeMs,
						pointCount: s.points.length,
						totalDistanceKm: 0.95,
					});
				},
				getPointsSince: (i: number) => JSON.stringify(read().points.slice(i)),
				getPoints: () => '[]',
				resumeLocationService: () => patch((s) => { s.resumes++; }),
				startLocationService: () => patch((s) => { s.starts++; s.points = []; }),
				stopLocationService: () => patch((s) => { s.tracking = false; }),
				discardSession: () => patch((s) => { s.tracking = false; s.points = []; }),
				isTracking: () => read().tracking,
				pauseTracking: () => patch((s) => { s.paused = true; }),
				resumeTracking: () => patch((s) => { s.paused = false; }),
				getIntervalState: () => '{}',
				getAvailableTtsVoices: () => '[]',
				hasTtsEngine: () => false,
				installTtsEngine: () => {},
				hasActivityRecognitionPermission: () => true,
				isIgnoringBatteryOptimizations: () => true,
				requestIgnoreBatteryOptimizations: () => {},
				// Lifting-workout notification bridge — inert here
				startWorkoutService: () => {},
				updateWorkoutState: () => {},
				startWorkoutRest: () => {},
				stopWorkoutRest: () => {},
				startWorkoutHold: () => {},
				stopWorkoutHold: () => {},
				stopWorkoutService: () => {},
				isWorkoutServiceRunning: () => false,
				drainWorkoutActions: () => '[]',
				consumePendingRoute: () => '',
			};
		},
		{ count: POINTS, seedWorkout: opts.seedWorkout, paused: opts.paused, pauseGap: !!opts.pauseGap, strength: !!opts.strength, staleCopy: !!opts.staleCopy }
	);
}

/** The runner goes on: `steps` more fixes, 50 m apart. */
export const fakeRun = (page: Page, steps: number) =>
	page.evaluate((n) => {
		const s = JSON.parse(sessionStorage.getItem('e2e_fake_gps')!);
		for (let i = 0; i < n; i++) {
			const last = s.points[s.points.length - 1];
			s.points.push({ ...last, lat: last.lat + 0.00045, timestamp: last.timestamp + 15_000 });
		}
		sessionStorage.setItem('e2e_fake_gps', JSON.stringify(s));
	}, steps);

export const fakeState = (page: Page) =>
	page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e_fake_gps') ?? 'null'));
