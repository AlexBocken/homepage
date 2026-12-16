import { describe, it, expect } from 'vitest';
import { catalogParams, catalogQueryFromParams } from '../../../src/lib/fitness/exerciseCatalog';
import { catalogFilters, exerciseDetails, searchCatalog, similarExercises, toSummary, withIcons } from '../../../src/lib/server/exerciseCatalog';
import { exercises, type Exercise } from '../../../src/lib/data/exercises';

describe('catalog query encoding', () => {
	it('round-trips through URL parameters in a stable order', () => {
		const q = { q: 'squat', type: 'non-stretch' as const, equipment: ['dumbbell', 'barbell'], muscles: ['quads'] };
		const params = catalogParams(q, 'de');
		expect(params.toString()).toBe('q=squat&type=non-stretch&eq=barbell&eq=dumbbell&muscle=quads&lang=de');
		const back = catalogQueryFromParams(params);
		expect(back.q).toBe('squat');
		expect(back.type).toBe('non-stretch');
		expect(back.equipment).toEqual(['barbell', 'dumbbell']);
		expect(back.muscles).toEqual(['quads']);
	});

	it('treats an unknown type as all and drops an empty search', () => {
		const back = catalogQueryFromParams(new URLSearchParams('type=bogus&q='));
		expect(back.type).toBe('all');
		expect(catalogParams({ q: '  ', type: 'all' }, 'en').toString()).toBe('lang=en');
	});
});

describe('server catalogue', () => {
	it('projects results to the slim summary', () => {
		const all = searchCatalog({}, 'en');
		expect(all.length).toBeGreaterThan(100);
		const first = all[0];
		expect(Object.keys(first).sort()).toEqual(
			['bodyPart', 'equipment', 'exerciseType', 'id', 'localBodyPart', 'localEquipment', 'localName', 'localTarget', 'name', 'target']
				.sort()
		);
		expect(first).not.toHaveProperty('overview');
	});

	it('has a thumbnail only where there is an animation', () => {
		const all = searchCatalog({}, 'en');
		expect(all.filter((e) => e.thumbnail).map((e) => [e.id, e.thumbnail])).toEqual([
			['squat-barbell', '/fitness/motion/icons.svg?v=abc#squat-barbell']
		]);
	});

	it('writes out the icons of the first ones only', () => {
		const squat = searchCatalog({}, 'en').filter((e) => e.thumbnail);
		expect(squat.length).toBe(1);
		expect(withIcons(squat)[0].icon).toEqual({ figure: 'M0 0z', gear: 'M1 1z' });
		expect(withIcons(squat, 0)[0]).not.toHaveProperty('icon');
	});

	it('keeps the strength tab free of cardio and the cardio tab to cardio', () => {
		expect(searchCatalog({ type: 'non-stretch' }, 'en').some((e) => e.bodyPart === 'cardio')).toBe(false);
		const cardio = searchCatalog({ type: 'cardio' }, 'en');
		expect(cardio.length).toBeGreaterThan(0);
		expect(cardio.every((e) => e.bodyPart === 'cardio')).toBe(true);
	});

	it('localises names in German', () => {
		const en = searchCatalog({ q: 'squat' }, 'en');
		const de = searchCatalog({ q: 'squat' }, 'de');
		expect(en.length).toBeGreaterThan(0);
		expect(de.length).toBeGreaterThan(0);
		const sample = exerciseDetails(en[0].id, 'de');
		expect(sample).toBeDefined();
		expect(toSummary(sample!).localName).toBe(sample!.localName);
	});

	it('lists filter options', () => {
		const f = catalogFilters();
		expect(f.bodyParts).toEqual(['arms', 'back', 'cardio', 'chest', 'core', 'legs', 'shoulders']);
		expect(f.equipment).toContain('kettlebell');
		expect(f.targets).toContain('quadriceps');
	});

	it('filters by the muscles the page shows, wide words included', () => {
		const ids = (muscle: string) => searchCatalog({ muscles: [muscle] }, 'en').map((e) => e.id);
		// "core" on its page
		expect(ids('obliques')).toContain('squat-barbell');
		// a further main muscle
		expect(ids('hip flexors')).toContain('bridge-pose-setu-bandhasana');
		expect(ids('adductors')).toContain('butterfly-yoga-pose');
		expect(ids('hamstrings')).not.toContain('butterfly-yoga-pose');
	});

	it('gives an exercise page its texts in the language asked for', () => {
		const de = exerciseDetails('pull-up-alt', 'de');
		expect(de?.id).toBe('pull-up');
		expect(de?.localInstructions.length).toBe(exerciseDetails('pull-up', 'en')?.localInstructions.length);
		expect(de?.overview).not.toBe(exerciseDetails('pull-up', 'en')?.overview);
		expect(exerciseDetails('not-an-exercise', 'de')).toBeUndefined();
	});

	it('suggests the exercises an entry names, and fills up with those for the same muscle', () => {
		const entry: Exercise = exercises.find((e) => e.id === 'squat-barbell')!;
		expect(similarExercises('squat-barbell', 'en').map((e) => e.id)).toEqual(entry.similar);
		const more = similarExercises('squat-barbell', 'en', 10);
		expect(more).toHaveLength(10);
		expect(new Set(more.map((e) => e.id)).size).toBe(10);
		expect(more.map((e) => e.id)).not.toContain('squat-barbell');
		expect(more.slice(4).every((e) => e.target === 'quadriceps')).toBe(true);
	});
});
