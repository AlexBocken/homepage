/**
 * Looking exercises up, naming them and reading their sets, in the browser and on the server. The list itself is
 * exercises.ts; searching it and the long texts are up to the server (`#lib/server/exerciseCatalog.ts`).
 */
import { canonicalExerciseId } from './exerciseAliases.ts';
import {
	exercises,
	type BodyPart,
	type Equipment,
	type Exercise,
	type ExerciseType,
	type MetricField,
	type Muscle
} from './exercises.ts';

export const METRIC_LABELS: Record<MetricField, string> = {
	weight: 'KG',
	reps: 'REPS',
	rpe: 'RPE',
	distance: 'KM',
	duration: 'MIN'
};

/** German words for body parts, equipment and muscles */
const termsDe: Record<BodyPart | Equipment | Muscle, string> = {
	// body parts
	arms: 'Arme',
	back: 'Rücken',
	cardio: 'Ausdauer',
	chest: 'Brust',
	core: 'Rumpf',
	legs: 'Beine',
	shoulders: 'Schultern',
	// equipment
	barbell: 'Langhantel',
	'body weight': 'Körpergewicht',
	cable: 'Kabelzug',
	dumbbell: 'Kurzhantel',
	kettlebell: 'Kettlebell',
	machine: 'Maschine',
	other: 'Sonstiges',
	// muscles
	abdominals: 'Bauchmuskeln',
	adductors: 'Adduktoren',
	'anterior deltoids': 'Vordere Deltamuskeln',
	biceps: 'Bizeps',
	brachioradialis: 'Oberarmspeichenmuskel',
	calves: 'Waden',
	'cardiovascular system': 'Herz-Kreislauf-System',
	'erector spinae': 'Rückenstrecker',
	forearms: 'Unterarme',
	glutes: 'Gesäss',
	grip: 'Griffkraft',
	hamstrings: 'Beinbeuger',
	'hip flexors': 'Hüftbeuger',
	'lateral deltoids': 'Seitliche Deltamuskeln',
	lats: 'Latissimus',
	neck: 'Nacken',
	obliques: 'Schräge Bauchmuskeln',
	pectorals: 'Brustmuskel',
	quadriceps: 'Quadrizeps',
	'rear deltoids': 'Hintere Deltamuskeln',
	rhomboids: 'Rautenmuskeln',
	'rotator cuff': 'Rotatorenmanschette',
	traps: 'Trapezmuskel',
	triceps: 'Trizeps'
};

export function translateTerm(term: string, lang: 'en' | 'de'): string {
	if (lang === 'en') return term;
	return (termsDe as Record<string, string>)[term] ?? term;
}

export interface LocalizedExercise {
	id: string;
	/** The English name; `localName` is the one to show. */
	name: string;
	exerciseType: ExerciseType;
	bodyPart: BodyPart;
	equipment: Equipment;
	target: Muscle;
	alsoTargets: readonly Muscle[];
	secondaryMuscles: readonly Muscle[];
	metrics: readonly MetricField[];
	bilateral: boolean;
	localName: string;
	localBodyPart: string;
	localEquipment: string;
	localTarget: string;
	localAlsoTargets: string[];
	localSecondaryMuscles: string[];
}

export function localizeExercise(e: Exercise, lang: 'en' | 'de'): LocalizedExercise {
	const alsoTargets = e.alsoTargets ?? [];
	return {
		id: e.id,
		name: e.name.en,
		exerciseType: e.type,
		bodyPart: e.bodyPart,
		equipment: e.equipment,
		target: e.target,
		alsoTargets,
		secondaryMuscles: e.secondaryMuscles,
		metrics: e.metrics,
		bilateral: e.bilateral ?? false,
		localName: e.name[lang],
		localBodyPart: translateTerm(e.bodyPart, lang),
		localEquipment: translateTerm(e.equipment, lang),
		localTarget: translateTerm(e.target, lang),
		localAlsoTargets: alsoTargets.map((m) => translateTerm(m, lang)),
		localSecondaryMuscles: e.secondaryMuscles.map((m) => translateTerm(m, lang))
	};
}

const byId = new Map<string, Exercise>(exercises.map((e) => [e.id, e]));

/** An exercise as the list has it, also under an id it used to have. */
export function exerciseEntry(id: string): Exercise | undefined {
	return byId.get(canonicalExerciseId(id));
}

export function getExerciseById(id: string, lang: 'en' | 'de' = 'en'): LocalizedExercise | undefined {
	const e = exerciseEntry(id);
	return e && localizeExercise(e, lang);
}

type Logs = { metrics: readonly MetricField[] };
type SetValues = Partial<Record<MetricField, number | null>>;

const ALL_METRICS: readonly MetricField[] = ['weight', 'reps', 'distance', 'duration', 'rpe'];

/** What a new set of an exercise asks for. An id nobody knows is taken for a lift. */
export function getExerciseMetrics(exercise: Logs | undefined): readonly MetricField[] {
	return exercise?.metrics ?? ['weight', 'reps', 'rpe'];
}

function heldMetrics(sets: readonly SetValues[]): MetricField[] {
	return ALL_METRICS.filter((metric) => sets.some((s) => (s[metric] ?? 0) > 0));
}

/**
 * What these saved sets are to be read as. Usually what the exercise logs; but what it logs can have changed since
 * (until the end of 2026 a wall sit asked for weight and reps), and then the sets say it themselves.
 */
export function loggedMetrics(exercise: Logs | undefined, sets: readonly SetValues[]): readonly MetricField[] {
	const own = getExerciseMetrics(exercise);
	const held = heldMetrics(sets);
	const readable = held.some((metric) => metric !== 'rpe' && own.includes(metric));
	return readable || !held.some((metric) => metric !== 'rpe') ? own : held;
}

/** These metrics and whatever else the sets hold, so that a table hides nothing. */
export function withHeldMetrics(metrics: readonly MetricField[], sets: readonly SetValues[]): MetricField[] {
	return [...metrics, ...heldMetrics(sets).filter((metric) => !metrics.includes(metric))];
}

/**
 * True when a set is defined by how long it was held rather than how much was
 * lifted — planks, held stretches, jump rope. Such a set carries no weight, so
 * summarising it as load × reps yields a meaningless "0 kg × 0".
 *
 * Deliberately keyed on the absence of `weight` rather than the absence of `reps`:
 * jump rope counts both duration and skips, and is still a timed exercise. Distance
 * is excluded so cardio (duration + distance) keeps its own pace/distance summary.
 */
export function isTimedMetrics(metrics: readonly MetricField[]): boolean {
	return metrics.includes('duration') && !metrics.includes('weight') && !metrics.includes('distance');
}

/** True when a set is a hold and nothing else: entered in seconds, with a timer that counts down. Not so a run, or skips. */
export function isHeldMetrics(metrics: readonly MetricField[]): boolean {
	return isTimedMetrics(metrics) && !metrics.includes('reps');
}
