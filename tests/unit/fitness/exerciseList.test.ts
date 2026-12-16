import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { exerciseAliases } from '#lib/data/exerciseAliases.ts';
import { exerciseDetails } from '#lib/server/exerciseCatalog.ts';
import { exercises, type Exercise } from '#lib/data/exercises.ts';
import { exerciseTexts } from '#lib/data/exerciseTexts.ts';
import { translateTerm } from '#lib/data/exerciseLookup.ts';
import { MUSCLE_GROUPS, muscleGroupsOf, musclesWorked } from '#lib/data/muscleMap.ts';

const all: readonly Exercise[] = exercises;
const listed = all.filter((e) => !e.retired);
const ids = new Set(all.map((e) => e.id));
const metricsOf = (id: string) => all.find((e) => e.id === id)?.metrics;

describe('the list of exercises', () => {
	it('has every id once, and none that was merged into another', () => {
		expect(ids.size).toBe(all.length);
		expect(all.filter((e) => Object.hasOwn(exerciseAliases, e.id))).toEqual([]);
	});

	it('has a name and a text for each in both languages', () => {
		expect(Object.keys(exerciseTexts).sort()).toEqual([...ids].sort());
		for (const { id, name } of all) {
			const { overview, instructions } = exerciseTexts[id as keyof typeof exerciseTexts];
			for (const lang of ['en', 'de'] as const) {
				expect(name[lang].trim(), id).toBeTruthy();
				expect(overview[lang].trim(), id).toBeTruthy();
				expect(instructions[lang].length, id).toBeGreaterThan(0);
				expect(instructions[lang].every((step) => step.trim()), id).toBe(true);
			}
			expect(instructions.de.length, id).toBe(instructions.en.length);
			expect([name.de, overview.de, ...instructions.de].join(), id).not.toContain('ß'); // ß-ok
		}
	});

	it('names no two exercises alike', () => {
		for (const lang of ['en', 'de'] as const) {
			const names = listed.map((e) => e.name[lang].toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
			expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
		}
	});

	it('follows the naming rules', () => {
		for (const { name } of listed) {
			expect(name.en).not.toMatch(/\b(Push|Pull|Chin|Step)[ -]?ups?\b(?<!-Up)/i);
			expect(name.en).not.toMatch(/\b(Bicep|Tricep)\b/);
			expect(name.en).not.toMatch(/-[a-z](?!o-|n-)/);
			expect(name.en[0]).toBe(name.en[0].toUpperCase());
		}
	});

	it('names muscles the map knows, each once, and in German too', () => {
		const groups: readonly string[] = MUSCLE_GROUPS;
		for (const e of all) {
			const muscles = [e.target, ...(e.alsoTargets ?? []), ...e.secondaryMuscles];
			expect(new Set(muscles).size, e.id).toBe(muscles.length);
			for (const muscle of muscles) {
				if (muscle !== 'cardiovascular system')
					expect(muscleGroupsOf(muscle).filter((g) => !groups.includes(g)), `${e.id}: ${muscle}`).toEqual([]);
				expect(translateTerm(muscle, 'de'), muscle).not.toBe(muscle);
			}
		}
		expect(exerciseDetails('bridge-pose-setu-bandhasana', 'de')?.localAlsoTargets).toEqual(['Hüftbeuger']);
	});

	it('counts a muscle as a main one or a secondary one, not as both', () => {
		const { primary, secondary } = musclesWorked({ target: 'abdominals', secondaryMuscles: ['core', 'obliques', 'glutes'] });
		expect([...primary]).toEqual(['abdominals']);
		expect([...secondary]).toEqual(['obliques', 'glutes']);
	});

	it('suggests only exercises that can be found, never the exercise itself', () => {
		const found = new Set(listed.map((e) => e.id));
		for (const { id, similar = [] } of all) {
			expect(similar.filter((s) => !found.has(s) || s === id), id).toEqual([]);
			expect(new Set(similar).size, id).toBe(similar.length);
		}
	});

	it('says for each what is logged', () => {
		for (const { id, metrics } of all) {
			const kind = [...metrics].filter((x) => x !== 'rpe').join();
			expect(['weight,reps', 'distance,duration', 'duration', 'duration,reps'], id).toContain(kind);
		}
		for (const id of ['run-on-treadmill', 'walking-on-treadmill', 'walking-on-incline-treadmill', 'assault-bike-run', 'running'])
			expect(metricsOf(id), id).toEqual(['distance', 'duration', 'rpe']);
		for (const id of ['wall-sit', 'l-sit-on-floor', 'calves-stretch', 'downward-facing-dog', 'plank'])
			expect(metricsOf(id), id).toEqual(['duration']);
		// Cardio by the clock, but counted: asking for a distance would be nonsense.
		for (const id of ['burpee', 'dumbbell-burpee', 'dumbbell-jumping-squat', 'jump-split', 'jumping-jack', 'left-hook-boxing', 'squat-thrust'])
			expect(metricsOf(id), id).toEqual(['weight', 'reps', 'rpe']);
	});

	it('counts the weight twice only with a dumbbell in each hand', () => {
		const twice = all.filter((e) => e.bilateral);
		expect(twice.filter((e) => e.equipment !== 'dumbbell')).toEqual([]);
		expect(twice.filter((e) => /one-arm|single-leg/i.test(e.name.en))).toEqual([]);
		expect(twice.map((e) => e.id)).toContain('arnold-press');
		expect(twice.map((e) => e.id)).not.toContain('goblet-squat-dumbbell');
	});
});

describe('the files behind it', () => {
	const src = resolve('src');

	it('keep the long texts on the server', () => {
		const importers = readdirSync(src, { recursive: true, encoding: 'utf8' })
			.filter((f) => /\.(ts|js|svelte)$/.test(f) && readFileSync(resolve(src, f), 'utf8').includes('exerciseTexts.ts\''));
		expect(importers.filter((f) => !f.startsWith('lib/server/'))).toEqual([]);
		expect(importers).not.toEqual([]);
	});

	it('can be read by plain node, as the animations do', () => {
		const read = `Promise.all(['exercises', 'exerciseTexts'].map((f) => import(${JSON.stringify(resolve(src, 'lib/data'))} + '/' + f + '.ts')))
			.then(([a, b]) => console.log(a.exercises.length, Object.keys(b.exerciseTexts).length))`;
		const out = execFileSync('node', ['--input-type=module', '-e', read], { encoding: 'utf8' });
		expect(out.trim()).toBe(`${all.length} ${all.length}`);
	});
});
