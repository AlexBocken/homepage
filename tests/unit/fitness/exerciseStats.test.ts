import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ sessions: [] as unknown[] }));
vi.mock('#utils/db.ts', () => ({ dbConnect: async () => {} }));
vi.mock('#lib/server/middleware/auth.ts', () => ({ requireAuth: async () => ({ nickname: 'nobody' }) }));
vi.mock('#models/WorkoutSession.ts', () => ({
	WorkoutSession: { find: () => ({ sort: () => ({ lean: async () => stored.sessions }) }) }
}));

import { GET } from '../../../src/routes/api/fitness/exercises/[id]/stats/+server';

const session = (exerciseId: string, day: number, ...sets: object[]) => ({
	startTime: new Date(2026, 0, day),
	exercises: [{ exerciseId, sets: sets.map((s) => ({ completed: true, ...s })) }]
});
const stats = async (id: string) =>
	(await GET({ params: { id }, locals: {} } as unknown as Parameters<typeof GET>[0])).json();
const values = (points: { value: number }[]) => points.map((p) => p.value);

describe('the statistics of an exercise', () => {
	beforeEach(() => (stored.sessions = []));

	it('add up the parts of a run', async () => {
		stored.sessions = [session('running', 1, { distance: 3, duration: 15 }, { distance: 2, duration: 11 })];
		const { charts, personalRecords } = await stats('running');
		expect(values(charts.distanceOverTime)).toEqual([5]);
		expect(values(charts.durationOverTime)).toEqual([26]);
		expect(personalRecords).toMatchObject({ bestDistance: 5, bestDuration: 26, maxWeight: 0 });
	});

	it('take the longest of several holds', async () => {
		stored.sessions = [session('wall-sit', 1, { duration: 0.5 }, { duration: 0.75 }), session('wall-sit', 2, { duration: 0.6 })];
		const { charts, personalRecords } = await stats('wall-sit');
		expect(values(charts.durationOverTime)).toEqual([0.75, 0.6]);
		expect(personalRecords.bestDuration).toBe(0.75);
	});

	it('show sets from before next to new ones', async () => {
		stored.sessions = [
			session('run-on-treadmill', 1, { weight: 5, reps: 20 }),
			session('run-on-treadmill', 2, { distance: 5, duration: 30 }),
			session('run-on-treadmill', 3, { distance: 9, duration: 50, completed: false })
		];
		const { charts, records, totalSessions } = await stats('run-on-treadmill');
		expect(values(charts.maxWeightOverTime)).toEqual([5]);
		expect(values(charts.distanceOverTime)).toEqual([5]);
		expect(records).toHaveLength(1);
		expect(totalSessions).toBe(3);
	});

	it('are empty for an exercise never done', async () => {
		const { charts, personalRecords } = await stats('plank');
		expect(Object.values(charts).flat()).toEqual([]);
		expect(personalRecords).toMatchObject({ bestDistance: 0, bestDuration: 0 });
	});
});
