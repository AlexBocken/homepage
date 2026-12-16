/**
 * Exercises that used to have an id of their own and were duplicates of another: old id -> kept id.
 * Keep entries for good: saved workouts, offline phones and old links still use the old ids.
 *
 * No imports: the browser uses this too.
 */
export const exerciseAliases: Record<string, string> = {
	'dumbbell-standing-calf-raise': 'calf-raise-standing',
	'standing-one-arm-circling': 'circles-arm',
	'standing-alternate-arms-circling': 'circles-arm',
	'bridge-mountain-climber': 'mountain-climber',
	'standing-leg-calf-raise-barbell': 'barbell-standing-calf-raise',
	'dip-on-floor-with-chair': 'bench-dip-on-floor',
	'calf-raise-from-deficit-chair': 'calf-raise-standing',
	'calves-stretch-standing': 'calves-stretch',
	'standing-arms-circling': 'circles-arm',
	'circles-knee-stretch-alt': 'circles-knee-stretch',
	'stationary-bike-run': 'cycling-indoor',
	'diamond-press': 'diamond-push-up',
	'diamond-push-up-alt': 'diamond-push-up',
	'one-arm-bent-over-row': 'dumbbell-row',
	'standing-calf-raise-dumbbell': 'calf-raise-standing',
	'dumbbell-stiff-leg-deadlift-alt': 'dumbbell-stiff-leg-deadlift',
	'elliptical-machine-walk': 'elliptical',
	'elliptical-machine-walk-alt': 'elliptical',
	'walk-elliptical-cross-trainer': 'elliptical',
	'feet-ankles-stretch-alt': 'feet-ankles-stretch',
	'extension-inclination-neck-stretch': 'front-and-back-neck-stretch',
	'two-front-toe-touching': 'front-toe-touching',
	'hanging-straight-leg-raise': 'hanging-leg-raise',
	'45-degree-hyperextension': 'hyperextension',
	'lying-lower-back-stretch-alt': 'lying-lower-back-stretch',
	'scissors': 'lying-scissor-kick',
	'neck-side-stretch-alt': 'neck-side-stretch',
	'side-neck-stretch': 'neck-side-stretch',
	'pull-up-alt': 'pull-up',
	'body-up': 'push-up-on-forearms',
	'bodyweight-rear-lunge': 'reverse-lunge',
	'side-two-front-toe-touching': 'side-toe-touching',
	'split-squats': 'split-squat',
	'tricep-dip-alt': 'tricep-dip',
};

/**
 * Taken off the list: text and picture never matched, or it needs something hardly anyone has. They can't be
 * found or picked any more, but a workout that holds one still shows its name and its page.
 */
export const retiredExercises: ReadonlySet<string> = new Set([
	'seated-row-towel',
	'pull-up-bent-knee-chairs',
	'inverted-chin-curl-bent-knee-chairs',
	'self-assisted-inverted-pullover',
	'lateral-raise-towel',
	'biceps-leg-concentration-curl',
	'sliding-floor-pulldown-towel',
	'lying-double-legs-biceps-curl-towel',
	'lying-double-legs-hammer-curl-towel',
	'two-legs-hammer-curl-towel',
	'two-legs-reverse-biceps-curl-towel',
	'elbow-flexion-articulations',
	'feet-ankles-side-to-side-stretch',
	'cable-seated-neck-flexion',
	'cable-seated-neck-extension',
]);

/** The id an exercise has today. */
export function canonicalExerciseId(id: string): string {
	return Object.hasOwn(exerciseAliases, id) ? exerciseAliases[id] : id;
}

/** Every id an exercise was ever saved under, for queries over stored workouts. */
export function exerciseIdsFor(id: string): string[] {
	const kept = canonicalExerciseId(id);
	return [kept, ...Object.keys(exerciseAliases).filter((old) => exerciseAliases[old] === kept)];
}

/** The same entries with today's ids, for anything about to be stored. */
export function withCanonicalIds<T extends { exerciseId?: string }>(entries: T[]): T[] {
	return entries.map((e) =>
		typeof e?.exerciseId === 'string' ? { ...e, exerciseId: canonicalExerciseId(e.exerciseId) } : e
	);
}

/** One workout's entries for an exercise. Usually one, but it can be in there twice. */
export function entriesOf<T extends { exerciseId: string }>(entries: T[], id: string): T[] {
	const kept = canonicalExerciseId(id);
	return entries.filter((e) => canonicalExerciseId(e.exerciseId) === kept);
}

/** A workout's exercises, each once, with the sets of all its entries. */
export function setsByExercise<S>(entries: { exerciseId: string; sets?: S[] }[]): { exerciseId: string; sets: S[] }[] {
	const out = new Map<string, S[]>();
	for (const e of entries) {
		const id = canonicalExerciseId(e.exerciseId);
		out.set(id, [...(out.get(id) ?? []), ...(e.sets ?? [])]);
	}
	return [...out].map(([exerciseId, sets]) => ({ exerciseId, sets }));
}
