import { describe, it, expect } from 'vitest';
import { getEnrichedExerciseById } from '../../../src/lib/data/exercisedb';
import { exercises } from '../../../src/lib/data/exercises';
import { exerciseOverrides } from '../../../src/lib/data/exerciseOverrides';

describe('muscles of an exercise', () => {
	it('keeps the list of a hand-written exercise, however long the scraped one is', () => {
		for (const own of exercises) {
			if (exerciseOverrides[own.id]?.secondaryMuscles || exerciseOverrides[own.id]?.target) continue;
			const shown = getEnrichedExerciseById(own.id);
			if (shown?.id !== own.id) continue; // retired
			expect(shown.secondaryMuscles, own.id).toEqual(own.secondaryMuscles);
		}
		expect(getEnrichedExerciseById('squat-barbell')?.secondaryMuscles).toContain('glutes');
	});

	it('shows every main muscle of a scraped exercise, in both languages', () => {
		const en = getEnrichedExerciseById('wall-sit', 'en');
		expect([en?.target, ...(en?.alsoTargets ?? [])]).toContain('quadriceps');
		const de = getEnrichedExerciseById('wall-sit', 'de');
		expect(de?.localAlsoTargets).toHaveLength(en?.alsoTargets.length ?? 0);
	});

	it('names no muscle twice', () => {
		for (const id of ['wall-sit', 'pull-up', 'commando-pull-up', 'push-up-on-forearms']) {
			const e = getEnrichedExerciseById(id)!;
			const all = [e.target, ...e.alsoTargets, ...e.secondaryMuscles];
			expect(new Set(all).size, id).toBe(all.length);
		}
	});
});
