import { describe, expect, it } from 'vitest';
import {
	canonicalExerciseId,
	entriesOf,
	exerciseAliases,
	exerciseIdsFor,
	retiredExercises,
	setsByExercise,
	withCanonicalIds
} from '#lib/data/exerciseAliases.ts';
import { exerciseOverrides } from '#lib/data/exerciseOverrides.ts';
import { exerciseDbMap, mergedExerciseDbIds } from '#lib/data/exercisedb-map.ts';
import { findSimilarExercises, getEnrichedExerciseById, searchAllExercises } from '#lib/data/exercisedb.ts';
import { getExerciseById } from '#lib/data/exercises.ts';

const all = searchAllExercises({ lang: 'de' });
const ids = new Set(all.map((e) => e.id));

describe('merged exercises', () => {
	it('lead to an exercise that exists, and are gone themselves', () => {
		for (const [old, kept] of Object.entries(exerciseAliases)) {
			expect(ids.has(kept), kept).toBe(true);
			expect(ids.has(old), old).toBe(false);
			expect(getEnrichedExerciseById(old)?.id).toBe(kept);
		}
	});

	it('resolve in the browser lookup too', () => {
		expect(getExerciseById('pull-up-alt')?.name).toBe('Pull-Up');
	});

	it('can no longer be found once retired, but still have a name and a page', () => {
		for (const id of retiredExercises) {
			expect(ids.has(id), id).toBe(false);
			expect(getEnrichedExerciseById(id)?.name, id).toBeTruthy();
			expect(canonicalExerciseId(id)).toBe(id);
		}
		for (const { id } of all)
			expect(findSimilarExercises(id).filter((e) => retiredExercises.has(e.id))).toEqual([]);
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

	it('are in ExerciseDB lists of related exercises only as the kept one, once', () => {
		for (const [edb, kept] of Object.entries(mergedExerciseDbIds)) {
			expect(ids.has(kept), kept).toBe(true);
			expect(exerciseDbMap[edb]).toBeUndefined();
		}
		for (const { id } of all) {
			const similar = findSimilarExercises(id).map((e) => e.id);
			expect(new Set(similar).size, id).toBe(similar.length);
			expect(similar).not.toContain(id);
		}
	});
});

describe('exercise names', () => {
	it('correct only exercises that exist', () => {
		for (const id of Object.keys(exerciseOverrides)) expect(ids.has(id) || retiredExercises.has(id), id).toBe(true);
	});

	it('are unique and complete in both languages', () => {
		for (const pick of [(e: (typeof all)[0]) => e.name, (e: (typeof all)[0]) => e.localName]) {
			const names = all.map((e) => pick(e).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
			expect(names.filter((n) => !n)).toEqual([]);
			expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
		}
	});

	it('follow the naming rules', () => {
		for (const { name, localName } of all) {
			expect(name).not.toMatch(/\b(Push|Pull|Chin|Step)[ -]?ups?\b(?<!-Up)/i);
			expect(name).not.toMatch(/\b(Bicep|Tricep)\b/);
			expect(name).not.toMatch(/-[a-z](?!o-|n-)/);
			expect(name[0]).toBe(name[0].toUpperCase());
			expect(localName).not.toContain('ß'); // ß-ok
		}
	});
});
