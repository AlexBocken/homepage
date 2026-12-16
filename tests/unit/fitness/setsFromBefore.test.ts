import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/svelte';
import SessionSetsTable from '#lib/components/fitness/SessionSetsTable.svelte';
import SetTable from '#lib/components/fitness/SetTable.svelte';
import { estimateCardioKcal } from '#lib/data/cardioKcalEstimate.ts';
import { getExerciseById, loggedMetrics, withHeldMetrics } from '#lib/data/exerciseLookup.ts';
import { bestSetLabel, setLabel } from '#lib/fitness/setSummary.ts';
import { createWorkout } from '#lib/js/workout.svelte.ts';
import { computeSessionKcal } from '#lib/server/computeSessionKcal.ts';

// Until the end of 2026 the workout page knew only half of the exercises and asked for weight and reps for the rest:
// also for a run on the treadmill or a wall sit. Those sets stay as they are, and phones with an older version go on
// sending more of them.

const nothing = vi.hoisted(() => ({ findOne: () => ({ lean: async () => null, sort: () => ({ lean: async () => null }) }) }));
vi.mock('#models/FitnessGoal.ts', () => ({ FitnessGoal: nothing }));
vi.mock('#models/BodyMeasurement.ts', () => ({ BodyMeasurement: nothing }));

const treadmill = 'run-on-treadmill';
const metrics = (id: string, sets: object[]) => loggedMetrics(getExerciseById(id), sets);
const columns = () => screen.getAllByRole('columnheader').map((th) => th.textContent?.trim());
const cells = () => screen.getAllByRole('cell').map((td) => td.textContent?.trim());

afterEach(cleanup);

describe('what saved sets are read as', () => {
	it('is what the exercise logs, as long as they hold any of it', () => {
		expect(metrics(treadmill, [{ distance: 5, duration: 28 }])).toEqual(['distance', 'duration', 'rpe']);
		expect(metrics(treadmill, [{ duration: 28 }])).toEqual(['distance', 'duration', 'rpe']);
		expect(metrics('pull-up', [{ reps: 8 }])).toEqual(['weight', 'reps', 'rpe']);
	});

	it('is what they hold, if that is something else', () => {
		expect(metrics(treadmill, [{ weight: 5, reps: 20, rpe: 7 }])).toEqual(['weight', 'reps', 'rpe']);
		expect(metrics('wall-sit', [{ weight: 0, reps: 45 }])).toEqual(['reps']);
		expect(metrics('burpee', [{ distance: 1, duration: 5 }])).toEqual(['distance', 'duration']);
	});

	it('stays what the exercise logs for empty sets, or an RPE alone', () => {
		expect(metrics('wall-sit', [])).toEqual(['duration']);
		expect(metrics('wall-sit', [{ weight: null, reps: null, rpe: 8 }])).toEqual(['duration']);
	});

	it('leaves out nothing of a mixed lot', () => {
		const sets = [{ duration: 0.75 }, { reps: 45 }];
		expect(withHeldMetrics(metrics('wall-sit', sets), sets)).toEqual(['duration', 'reps']);
	});
});

describe('such sets on the page', () => {
	it('are summed up on the card', () => {
		expect(bestSetLabel([{ weight: 5, reps: 20 }], treadmill, 'en')).toBe('5 kg × 20');
		expect(bestSetLabel([{ distance: 5.2, duration: 28 }], treadmill, 'en')).toBe('5.2 km · 28 min');
		expect(bestSetLabel([{ duration: 0.75 }], 'wall-sit', 'de')).toBe('45 s');
		expect(bestSetLabel([{ distance: 2, duration: 10 }], 'burpee', 'en')).toBe('2 km · 10 min');
	});

	it('keep their columns in the table', () => {
		render(SessionSetsTable, { exerciseId: treadmill, sets: [{ weight: 5, reps: 20 }] });
		expect(columns().slice(1, 3)).toEqual(['KG', 'REPS']);
		expect(cells().slice(1, 3)).toEqual(['5', '20']);
	});

	it('get a table with time and reps when both were logged', () => {
		render(SessionSetsTable, { exerciseId: 'wall-sit', sets: [{ duration: 0.75 }, { reps: 45 }] });
		expect(columns()).toEqual(['SET', 'TIME', 'REPS', 'RPE']);
		expect(cells()).toEqual(['1', '45 s', '—', '—', '2', '—', '45', '—']);
	});

	it('show with units as the values of last time, where the columns ask for something else', () => {
		const sets = [{ distance: null, duration: null, completed: false }];
		render(SetTable, { sets, previousSets: [{ weight: 5, reps: 20 }], metrics: ['distance', 'duration', 'rpe'], editable: true });
		expect(screen.getByText('5 kg × 20')).toBeTruthy();
		cleanup();
		render(SetTable, { sets, previousSets: [{ reps: 45 }], metrics: ['duration'], editable: true, timedHold: true });
		expect(screen.getByText('45 reps')).toBeTruthy();
		cleanup();
		render(SetTable, { sets, previousSets: [{ duration: 0.75 }], metrics: ['weight', 'reps', 'rpe'], editable: true });
		expect(screen.getByText('45 s')).toBeTruthy();
	});

	it('look as before where nothing has changed', () => {
		const sets = [{ weight: null, reps: null, completed: false }];
		render(SetTable, { sets, previousSets: [{ weight: 60, reps: 8, rpe: 7 }], metrics: ['weight', 'reps', 'rpe'], editable: true });
		expect(screen.getByText('60 × 8@7')).toBeTruthy();
	});
});

describe('one set in words', () => {
	it('names only what is there', () => {
		expect(setLabel({ weight: 60, reps: 10 }, ['weight', 'reps', 'rpe'], 'en')).toBe('60 kg × 10');
		expect(setLabel({ reps: 10 }, ['weight', 'reps', 'rpe'], 'de')).toBe('10 Whlg.');
		expect(setLabel({ distance: 5, duration: 25 }, ['distance', 'duration', 'rpe'], 'en')).toBe('5 km × 25 min');
		expect(setLabel({ duration: 0.75 }, ['duration'], 'en')).toBe('45 s');
		expect(setLabel({}, ['duration'], 'en')).toBe('—');
	});
});

describe('the energy of a workout', () => {
	const kcal = (exerciseId: string, set: object) =>
		computeSessionKcal([{ exerciseId, name: exerciseId, sets: [{ ...set, completed: true }] }], 'nobody');

	it('comes from distance and time on the treadmill', async () => {
		expect((await kcal(treadmill, { distance: 5, duration: 30 }))?.methods).toEqual(['met-speed']);
		const run = { distanceKm: 5, durationMin: 30 };
		expect(estimateCardioKcal(treadmill, 80, run)).toEqual(estimateCardioKcal('running', 80, run));
		for (const id of ['walking-on-treadmill', 'walking-on-incline-treadmill', 'assault-bike-run'])
			expect(estimateCardioKcal(id, 80, { durationMin: 30 }).kcal, id).toBeGreaterThan(0);
	});

	it('comes from weight and reps for a set that holds those', async () => {
		expect((await kcal(treadmill, { weight: 5, reps: 20 }))?.methods).toEqual(['lytle']);
	});

	it('counts two dumbbells twice', async () => {
		const set = { weight: 20, reps: 500 };
		const both = (await kcal('arnold-press', set))!;
		expect(both.kcal).toBeGreaterThan((await kcal('goblet-squat-dumbbell', set))!.kcal);
	});
});

describe('a plan from before', () => {
	it('starts without the values its exercise no longer logs', () => {
		const workout = createWorkout();
		workout.startFromTemplate({
			_id: 't',
			name: 'Legs',
			exercises: [
				{ exerciseId: 'wall-sit', sets: [{ weight: 5, reps: 1, duration: 0.5 }] },
				{ exerciseId: 'squat-barbell', sets: [{ weight: 60, reps: 5, rpe: 8 }] },
				{ exerciseId: 'not-an-exercise', sets: [{ distance: 3, reps: 2 }] }
			]
		});
		const [sit, squat, unknown] = workout.exercises.map((e) => e.sets[0]);
		expect(sit).toMatchObject({ weight: null, reps: null, duration: 0.5 });
		expect(squat).toMatchObject({ weight: 60, reps: 5, rpe: 8 });
		expect(unknown).toMatchObject({ distance: 3, reps: 2 });
		workout.cancel();
	});
});
