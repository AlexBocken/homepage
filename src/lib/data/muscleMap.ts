/** The muscle groups of the body map and the filters, and what our exercises' words for muscles mean there. */

/** Ordered muscle groups for consistent display (anatomical top→bottom, front→back) */
export const MUSCLE_GROUPS = [
	'neck',
	'traps',
	'anterior deltoids',
	'lateral deltoids',
	'rear deltoids',
	'rotator cuff',
	'pectorals',
	'biceps',
	'brachioradialis',
	'triceps',
	'forearms',
	'lats',
	'erector spinae',
	'abdominals',
	'obliques',
	'hip flexors',
	'glutes',
	'quadriceps',
	'adductors',
	'hamstrings',
	'calves',
] as const;

export type MuscleGroup = typeof MUSCLE_GROUPS[number];

/**
 * Wider words in our own exercises, and the groups they stand for. The videos read
 * them the same way (scripts/motion/lib/muscles.py).
 */
const WIDER: Record<string, string[]> = {
	core: ['abdominals', 'obliques'],
	shoulders: ['anterior deltoids', 'lateral deltoids', 'rear deltoids'],
	deltoids: ['anterior deltoids', 'lateral deltoids', 'rear deltoids'],
	rhomboids: ['traps'],
	spine: ['erector spinae'],
	chest: ['pectorals'],
	quads: ['quadriceps'],
	grip: ['forearms'],
	'achilles tendon': ['calves'],
};

/** The groups a muscle's name stands for, as the map and the filters know them. */
export function muscleGroupsOf(name: string): string[] {
	return Object.hasOwn(WIDER, name) ? WIDER[name] : [name];
}

/** The groups an exercise works, each once: a main one isn't a secondary one as well. */
export function musclesWorked(e: {
	target: string;
	alsoTargets?: readonly string[];
	secondaryMuscles: readonly string[];
}): { primary: Set<string>; secondary: Set<string> } {
	const primary = new Set([e.target, ...(e.alsoTargets ?? [])].flatMap(muscleGroupsOf));
	const secondary = new Set(e.secondaryMuscles.flatMap(muscleGroupsOf).filter((g) => !primary.has(g)));
	return { primary, secondary };
}

/** The muscles to look for when somebody picks a part of the body. */
export const BODY_PART_MUSCLES: Record<string, MuscleGroup[]> = {
	arms: ['biceps', 'brachioradialis', 'forearms', 'triceps'],
	back: ['erector spinae', 'lats', 'traps'],
	chest: ['pectorals'],
	core: ['abdominals', 'obliques'],
	legs: ['adductors', 'calves', 'glutes', 'hamstrings', 'hip flexors', 'quadriceps'],
	shoulders: ['anterior deltoids', 'lateral deltoids', 'rear deltoids', 'rotator cuff'],
};

/** German translations for muscle group display names */
export const MUSCLE_GROUP_DE: Record<string, string> = {
	'neck': 'Nacken',
	'traps': 'Trapezmuskel',
	'anterior deltoids': 'Vordere Deltamuskeln',
	'lateral deltoids': 'Seitliche Deltamuskeln',
	'rear deltoids': 'Hintere Deltamuskeln',
	'rotator cuff': 'Rotatorenmanschette',
	'pectorals': 'Brustmuskel',
	'biceps': 'Bizeps',
	'brachioradialis': 'Oberarmspeichenmuskel',
	'triceps': 'Trizeps',
	'forearms': 'Unterarme',
	'lats': 'Latissimus',
	'erector spinae': 'Rückenstrecker',
	'abdominals': 'Bauchmuskeln',
	'obliques': 'Schräge Bauchmuskeln',
	'hip flexors': 'Hüftbeuger',
	'glutes': 'Gesäss',
	'quadriceps': 'Quadrizeps',
	'adductors': 'Adduktoren',
	'hamstrings': 'Beinbeuger',
	'calves': 'Waden',
};
