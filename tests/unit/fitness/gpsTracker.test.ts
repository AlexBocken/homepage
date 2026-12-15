import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeBestEfforts } from '#lib/fitness/bestEfforts.ts';
import { computeSplits } from '#lib/fitness/gpsSeries.js';
import { activeRoute, createGpsTracker, trackDistance, type GpsPoint } from '#lib/js/gps.svelte.ts';

vi.mock('@tauri-apps/plugin-geolocation', () => ({
	checkPermissions: async () => ({ location: 'granted' }),
	requestPermissions: async () => ({ location: 'granted' })
}));

const KM = 1 / 111.19493; // degrees of latitude
/** A point `km` north of the start after `seconds`. */
const at = (km: number, seconds: number, flags: Partial<GpsPoint> = {}): GpsPoint => ({
	lat: 47 + km * KM, lng: 8, timestamp: seconds * 1000, ...flags
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	delete (window as any).AndroidBridge;
	delete (window as any).__TAURI__;
});

describe('distance across a pause', () => {
	// 1 km in 5 min, then 10 min paused in a bus for 8 km, then 1 km in 5 min.
	const run = [
		at(0, 0), at(0.5, 150), at(1, 300),
		at(5, 600, { paused: true }), at(9, 900, { paused: true }),
		at(9, 903, { gap: true }), at(9.5, 1053), at(10.001, 1203)
	];

	it('counts only what was run', () => {
		expect(trackDistance(run)).toBeCloseTo(2, 2);
	});

	it('saves the route without the pause, and the time without it', () => {
		const { track, minutes } = activeRoute(run);
		expect(track).toHaveLength(6);
		expect(track.some((p) => p.paused)).toBe(false);
		expect(trackDistance(track)).toBeCloseTo(2, 2);
		expect(minutes).toBeCloseTo(10, 1);
	});

	it('a bus ride makes no record, nor a split', () => {
		const { track } = activeRoute(run);
		const efforts = computeBestEfforts(track);
		expect(efforts.map((e) => e.km)).toEqual([1, 2]);
		expect(efforts[0].seconds).toBeCloseTo(300, 0);
		expect(computeSplits(track).length).toBeLessThanOrEqual(2);
	});

	it('a track from an app that marks nothing stays as it is', () => {
		const plain = [at(0, 0), at(1, 300), at(2, 600)];
		expect(activeRoute(plain)).toEqual({ track: plain, minutes: 10 });
		expect(trackDistance(plain)).toBeCloseTo(2, 2);
	});
});

describe('with an app from before sessions survived a reload', () => {
	function oldApp() {
		let buffer: GpsPoint[] = [];
		const calls: string[] = [];
		(window as any).__TAURI__ = {};
		(window as any).AndroidBridge = {
			startLocationService: () => calls.push('start'),
			stopLocationService: () => calls.push('stop'),
			// Hands every point out once
			getPoints: () => {
				const out = buffer;
				buffer = [];
				return JSON.stringify(out);
			},
			isTracking: () => true,
			pauseTracking: () => calls.push('pause'),
			resumeTracking: () => calls.push('resume'),
			getIntervalState: () => '{}',
			getAvailableTtsVoices: () => '[]',
			hasTtsEngine: () => false,
			installTtsEngine: () => {}
		};
		return { calls, record: (...points: GpsPoint[]) => void buffer.push(...points) };
	}

	it('still records, pauses and saves', async () => {
		const app = oldApp();
		const gps = createGpsTracker();
		expect(gps.isTracking).toBe(false);
		expect(gps.nativeState()).toBeNull();
		expect(await gps.start()).toBe(true);
		app.record(at(0, 0), at(0.5, 150));
		vi.advanceTimersByTime(3000);
		gps.pauseTracking();
		gps.resumeTracking();
		app.record(at(1, 300));
		const track = await gps.stop();
		expect(track).toHaveLength(3);
		expect(trackDistance(track)).toBeCloseTo(1, 3);
		expect(app.calls).toEqual(['start', 'pause', 'resume', 'stop']);
		expect(gps.batteryExempt()).toBe(true);
		expect(gps.cadenceAvailable()).toBe(true);
		expect(() => gps.discardNative()).not.toThrow();
	});
});
