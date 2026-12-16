import { describe, expect, it } from 'vitest';
import {
	canonicalExerciseId,
	entriesOf,
	exerciseAliases,
	exerciseIdsFor,
	setsByExercise,
	withCanonicalIds
} from '#lib/data/exerciseAliases.ts';
import { exerciseEntry, getExerciseById } from '#lib/data/exerciseLookup.ts';
import { exercises, type Exercise } from '#lib/data/exercises.ts';
import { exerciseDetails, searchCatalog, similarExercises } from '#lib/server/exerciseCatalog.ts';

const ids = new Set(searchCatalog({}, 'de').map((e) => e.id));
const retired = exercises.filter((e: Exercise) => e.retired).map((e) => e.id);

describe('merged exercises', () => {
	it('lead to an exercise that exists, and are gone themselves', () => {
		for (const [old, kept] of Object.entries(exerciseAliases)) {
			expect(ids.has(kept), kept).toBe(true);
			expect(ids.has(old), old).toBe(false);
			expect(exerciseEntry(old)?.id).toBe(kept);
		}
	});

	it('resolve in the browser lookup too', () => {
		expect(getExerciseById('pull-up-alt')?.name).toBe('Pull-Up');
	});

	it('can no longer be found once retired, but still have a name and a page', () => {
		expect(retired).toHaveLength(15);
		for (const id of retired) {
			expect(ids.has(id), id).toBe(false);
			expect(getExerciseById(id)?.name, id).toBeTruthy();
			expect(exerciseDetails(id, 'de')?.localInstructions.length, id).toBeGreaterThan(0);
			expect(canonicalExerciseId(id)).toBe(id);
		}
		for (const id of ids)
			expect(similarExercises(id, 'en').filter((e) => retired.includes(e.id as (typeof retired)[0]))).toEqual([]);
	});

	it('keep an unknown id, also one named like an object method', () => {
		expect(canonicalExerciseId('nope')).toBe('nope');
		expect(canonicalExerciseId('constructor')).toBe('constructor');
	});

	it('are found under every id they were saved with', () => {
		expect(exerciseIdsFor('pull-up-alt').sort()).toEqual(['pull-up', 'pull-up-alt']);
		expect(exerciseIdsFor('squat-barbell')).toEqual(['squat-barbell']);
	});

	it('join the sets of a workout that holds both', () => {
		const workout = [
			{ exerciseId: 'pull-up', sets: [1, 2] },
			{ exerciseId: 'plank', sets: [9] },
			{ exerciseId: 'pull-up-alt', sets: [3] }
		];
		expect(entriesOf(workout, 'pull-up')).toHaveLength(2);
		expect(setsByExercise(workout)).toEqual([
			{ exerciseId: 'pull-up', sets: [1, 2, 3] },
			{ exerciseId: 'plank', sets: [9] }
		]);
		expect(withCanonicalIds(workout).map((e) => e.exerciseId)).toEqual(['pull-up', 'plank', 'pull-up']);
	});
});
