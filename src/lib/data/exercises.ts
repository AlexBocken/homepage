import { canonicalExerciseId } from './exerciseAliases.ts';

export type MetricField = 'weight' | 'reps' | 'rpe' | 'distance' | 'duration';

export const METRIC_LABELS: Record<MetricField, string> = {
	weight: 'KG',
	reps: 'REPS',
	rpe: 'RPE',
	distance: 'KM',
	duration: 'MIN'
};

export const METRIC_PRESETS = {
	strength: ['weight', 'reps', 'rpe'] as MetricField[],
	cardio: ['distance', 'duration', 'rpe'] as MetricField[],
	timed: ['duration', 'reps'] as MetricField[]
};

export type ExerciseType = 'STRENGTH' | 'CARDIO' | 'PLYOMETRICS' | 'YOGA' | 'STRETCHING' | 'WEIGHTLIFTING';

export interface Exercise {
	id: string;
	name: string;
	bodyPart: string;
	equipment: string;
	target: string;
	secondaryMuscles: string[];
	instructions: string[];
	metrics?: MetricField[];
	bilateral?: boolean; // true = weight entered is per hand, actual load is 2×
	imageUrl?: string;
	exerciseType?: ExerciseType;
	de?: { name: string; instructions: string[] };
}

/** German translations for category terms (bodyPart, equipment, target, muscles) */
const termsDe: Record<string, string> = {
	// bodyPart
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
	// target + secondaryMuscles
	abdominals: 'Bauchmuskeln',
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
	obliques: 'Schräge Bauchmuskeln',
	pectorals: 'Brustmuskel',
	quadriceps: 'Quadrizeps',
	'rear deltoids': 'Hintere Deltamuskeln',
	rhomboids: 'Rautenmuskeln',
	'rotator cuff': 'Rotatorenmanschette',
	traps: 'Trapezmuskel',
	triceps: 'Trizeps',
};

export function translateTerm(term: string, lang: 'en' | 'de'): string {
	if (lang === 'en') return term;
	return termsDe[term] ?? term;
}

export interface LocalizedExercise extends Exercise {
	localName: string;
	localBodyPart: string;
	localEquipment: string;
	localTarget: string;
	localSecondaryMuscles: string[];
	localInstructions: string[];
}

export function localizeExercise(e: Exercise, lang: 'en' | 'de'): LocalizedExercise {
	return {
		...e,
		localName: lang === 'de' && e.de ? e.de.name : e.name,
		localBodyPart: translateTerm(e.bodyPart, lang),
		localEquipment: translateTerm(e.equipment, lang),
		localTarget: translateTerm(e.target, lang),
		localSecondaryMuscles: e.secondaryMuscles.map(m => translateTerm(m, lang)),
		localInstructions: lang === 'de' && e.de ? e.de.instructions : e.instructions,
	};
}

export function getExerciseMetrics(exercise: Exercise | undefined): MetricField[] {
	if (exercise?.metrics) return exercise.metrics;
	if (exercise?.bodyPart === 'cardio') return METRIC_PRESETS.cardio;
	return METRIC_PRESETS.strength;
}

/**
 * True when a set is defined by how long it was held rather than how much was
 * lifted — planks, the 15 stretches, jump rope. Such a set carries no weight, so
 * summarising it as load × reps yields a meaningless "0 kg × 0".
 *
 * Deliberately keyed on the absence of `weight` rather than the absence of `reps`:
 * jump rope counts both duration and skips, and is still a timed exercise. Distance
 * is excluded so cardio (duration + distance) keeps its own pace/distance summary.
 */
export function isTimedMetrics(metrics: MetricField[]): boolean {
	return metrics.includes('duration') && !metrics.includes('weight') && !metrics.includes('distance');
}

export const exercises: Exercise[] = [
	// === CHEST ===
	{
		id: 'bench-press-barbell',
		name: 'Bench Press (Barbell)',
		bodyPart: 'chest',
		equipment: 'barbell',
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids'],
		instructions: [
			'Lie flat on the bench holding the barbell with a shoulder-width pronated grip.',
			'Retract scapula and have elbows between 45 to 90 degree angle.',
			'Lower the bar to mid-chest level.',
			'Press the bar back up to the starting position, fully extending the arms.'
		]
	,
		de: {
			name: 'Bankdrücken (Langhantel)',
			instructions: [
			'Flach auf die Bank legen und die Langhantel mit schulterbreitem Obergriff greifen.',
			'Schulterblätter zusammenziehen, Ellbogen in einem 45- bis 90-Grad-Winkel halten.',
			'Die Stange bis zur Brustmitte absenken.',
			'Die Stange zurück in die Ausgangsposition drücken und die Arme vollständig strecken.'
			]
		}},
	{
		id: 'incline-bench-press-barbell',
		name: 'Incline Bench Press (Barbell)',
		bodyPart: 'chest',
		equipment: 'barbell',
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids'],
		instructions: [
			'Set the bench to a 30-45 degree incline.',
			'Lie back and grip the barbell slightly wider than shoulder width.',
			'Lower the bar to the upper chest.',
			'Press back up to full extension.'
		]
	,
		de: {
			name: 'Schrägbankdrücken (Langhantel)',
			instructions: [
			'Die Bank auf 30-45 Grad Neigung einstellen.',
			'Zurücklehnen und die Langhantel etwas breiter als schulterbreit greifen.',
			'Die Stange zur oberen Brust absenken.',
			'Zurück in die volle Streckung drücken.'
			]
		}},
	{
		id: 'decline-bench-press-barbell',
		name: 'Decline Bench Press (Barbell)',
		bodyPart: 'chest',
		equipment: 'barbell',
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids'],
		instructions: [
			'Set the bench to a decline angle and secure your legs.',
			'Grip the barbell slightly wider than shoulder width.',
			'Lower the bar to the lower chest.',
			'Press back up to full extension.'
		]
	,
		de: {
			name: 'Negativ-Bankdrücken (Langhantel)',
			instructions: [
			'Die Bank in eine negative Neigung bringen und die Beine sichern.',
			'Die Langhantel etwas breiter als schulterbreit greifen.',
			'Die Stange zur unteren Brust absenken.',
			'Zurück in die volle Streckung drücken.'
			]
		}},
	{
		id: 'bench-press-close-grip-barbell',
		name: 'Close-Grip Bench Press (Barbell)',
		bodyPart: 'arms',
		equipment: 'barbell',
		target: 'triceps',
		secondaryMuscles: ['pectorals', 'anterior deltoids'],
		instructions: [
			'Lie flat on the bench and grip the barbell with hands shoulder-width apart or slightly narrower.',
			'Lower the bar to the lower chest, keeping elbows close to the body.',
			'Press the bar back up to full extension.'
		]
	,
		de: {
			name: 'Enges Bankdrücken (Langhantel)',
			instructions: [
			'Flach auf die Bank legen und die Langhantel schulterbreit oder etwas enger greifen.',
			'Die Stange zur unteren Brust absenken, Ellbogen nah am Körper halten.',
			'Die Stange zurück in die volle Streckung drücken.'
			]
		}},
	{
		id: 'bench-press-dumbbell',
		name: 'Bench Press (Dumbbell)',
		bodyPart: 'chest',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids'],
		instructions: [
			'Lie flat on the bench holding a dumbbell in each hand at chest level.',
			'Press the dumbbells up until arms are fully extended.',
			'Lower the dumbbells back to chest level with control.'
		]
	,
		de: {
			name: 'Bankdrücken (Kurzhantel)',
			instructions: [
			'Flach auf die Bank legen, je eine Kurzhantel auf Brusthöhe halten.',
			'Die Kurzhanteln nach oben drücken, bis die Arme vollständig gestreckt sind.',
			'Die Kurzhanteln kontrolliert zurück auf Brusthöhe senken.'
			]
		}},
	{
		id: 'incline-bench-press-dumbbell',
		name: 'Incline Bench Press (Dumbbell)',
		bodyPart: 'chest',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids'],
		instructions: [
			'Set the bench to a 30-45 degree incline.',
			'Hold a dumbbell in each hand at chest level.',
			'Press the dumbbells up until arms are fully extended.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Schrägbankdrücken (Kurzhantel)',
			instructions: [
			'Die Bank auf 30-45 Grad Neigung einstellen.',
			'Je eine Kurzhantel auf Brusthöhe halten.',
			'Die Kurzhanteln nach oben drücken, bis die Arme vollständig gestreckt sind.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'chest-fly-dumbbell',
		name: 'Chest Fly (Dumbbell)',
		bodyPart: 'chest',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'pectorals',
		secondaryMuscles: ['anterior deltoids'],
		instructions: [
			'Lie flat on the bench holding dumbbells above your chest with arms slightly bent.',
			'Lower the dumbbells out to the sides in a wide arc.',
			'Bring the dumbbells back together above your chest.'
		]
	,
		de: {
			name: 'Fliegende (Kurzhantel)',
			instructions: [
			'Flach auf die Bank legen und Kurzhanteln mit leicht gebeugten Armen über der Brust halten.',
			'Die Kurzhanteln in einem weiten Bogen zur Seite absenken.',
			'Die Kurzhanteln wieder über der Brust zusammenführen.'
			]
		}},
	{
		id: 'chest-dip',
		name: 'Chest Dip',
		bodyPart: 'chest',
		equipment: 'body weight',
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids'],
		instructions: [
			'Grip the parallel bars and lift yourself up.',
			'Lean forward slightly and lower your body by bending the elbows.',
			'Lower until you feel a stretch in the chest.',
			'Push back up to the starting position.'
		]
	,
		de: {
			name: 'Dips (Brust)',
			instructions: [
			'Die Parallelbarren greifen und sich hochdrücken.',
			'Leicht nach vorne lehnen und den Körper durch Beugen der Ellbogen absenken.',
			'Absenken, bis eine Dehnung in der Brust spürbar ist.',
			'Zurück in die Ausgangsposition drücken.'
			]
		}},
	{
		id: 'push-up',
		name: 'Push-Up',
		bodyPart: 'chest',
		equipment: 'body weight',
		target: 'pectorals',
		secondaryMuscles: ['triceps', 'anterior deltoids', 'core'],
		instructions: [
			'Start in a plank position with hands slightly wider than shoulder width.',
			'Lower your body until your chest nearly touches the floor.',
			'Push back up to the starting position.'
		]
	,
		de: {
			name: 'Liegestütz',
			instructions: [
			'In einer Plank-Position starten, Hände etwas breiter als schulterbreit.',
			'Den Körper absenken, bis die Brust fast den Boden berührt.',
			'Zurück in die Ausgangsposition drücken.'
			]
		}},
	{
		id: 'cable-crossover',
		name: 'Cable Crossover',
		bodyPart: 'chest',
		equipment: 'cable',
		target: 'pectorals',
		secondaryMuscles: ['anterior deltoids'],
		instructions: [
			'Set both pulleys to the highest position and grip the handles.',
			'Step forward and bring the handles together in front of your chest in a hugging motion.',
			'Slowly return to the starting position.'
		]
	,
		de: {
			name: 'Kabelzug-Crossover',
			instructions: [
			'Beide Kabelzüge auf die höchste Position einstellen und die Griffe fassen.',
			'Einen Schritt nach vorne machen und die Griffe in einer Umarmungsbewegung vor der Brust zusammenführen.',
			'Langsam in die Ausgangsposition zurückkehren.'
			]
		}},

	// === BACK ===
	{
		id: 'bent-over-row-barbell',
		name: 'Bent-Over Row (Barbell)',
		bodyPart: 'back',
		equipment: 'barbell',
		target: 'lats',
		secondaryMuscles: ['rhomboids', 'biceps', 'rear deltoids'],
		instructions: [
			'Stand with feet shoulder-width apart, bend at the hips with a slight knee bend.',
			'Grip the barbell with an overhand grip, hands slightly wider than shoulder width.',
			'Pull the bar towards your lower chest/upper abdomen.',
			'Lower the bar back down with control.'
		]
	,
		de: {
			name: 'Vorgebeugtes Rudern (Langhantel)',
			instructions: [
			'Schulterbreit stehen, in der Hüfte beugen mit leichter Kniebeugung.',
			'Die Langhantel im Obergriff etwas breiter als schulterbreit greifen.',
			'Die Stange zum unteren Brustkorb/oberen Bauch ziehen.',
			'Die Stange kontrolliert absenken.'
			]
		}},
	{
		id: 'deadlift-barbell',
		name: 'Deadlift (Barbell)',
		bodyPart: 'back',
		equipment: 'barbell',
		target: 'erector spinae',
		secondaryMuscles: ['glutes', 'hamstrings', 'lats', 'traps'],
		instructions: [
			'Stand with feet hip-width apart, barbell over mid-foot.',
			'Bend at hips and knees, grip the bar just outside your knees.',
			'Keep your back flat, chest up, and drive through your heels to stand up.',
			'Lower the bar back to the floor with control.'
		]
	,
		de: {
			name: 'Kreuzheben (Langhantel)',
			instructions: [
			'Hüftbreit stehen, Langhantel über der Fussmitte.',
			'In Hüfte und Knien beugen, die Stange knapp ausserhalb der Knie greifen.',
			'Rücken gerade halten, Brust raus, durch die Fersen nach oben drücken.',
			'Die Stange kontrolliert zurück zum Boden senken.'
			]
		}},
	{
		id: 'pull-up',
		name: 'Pull-Up',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'lats',
		secondaryMuscles: ['traps', 'rotator cuff', 'biceps', 'rear deltoids', 'brachioradialis'],
		instructions: [
			'Hang from a pull-up bar with an overhand grip, hands slightly wider than shoulder width.',
			'Pull your shoulder blades down and back and brace your core. Bend your knees and cross your ankles if the bar is low.',
			'Pull yourself up without swinging until your chin is above the bar.',
			'Pause briefly, then lower yourself with control until your arms are fully extended.'
		]
	,
		de: {
			name: 'Klimmzug',
			instructions: [
			'An einer Klimmzugstange mit Obergriff hängen, Hände etwas breiter als schulterbreit.',
			'Die Schulterblätter nach hinten unten ziehen und den Rumpf anspannen. Bei tiefer Stange die Knie beugen und die Knöchel kreuzen.',
			'Sich ohne Schwung hochziehen, bis das Kinn über der Stange ist.',
			'Kurz innehalten, dann kontrolliert absenken, bis die Arme ganz gestreckt sind.'
			]
		}},
	{
		id: 'chin-up',
		name: 'Chin-Up',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'lats',
		secondaryMuscles: ['biceps', 'rhomboids'],
		instructions: [
			'Hang from a pull-up bar with an underhand (supinated) grip, hands shoulder-width apart.',
			'Pull yourself up until your chin is above the bar.',
			'Lower yourself back down with control.'
		]
	,
		de: {
			name: 'Klimmzug (Untergriff)',
			instructions: [
			'An einer Klimmzugstange im Untergriff hängen, Hände schulterbreit.',
			'Sich hochziehen, bis das Kinn über der Stange ist.',
			'Kontrolliert wieder absenken.'
			]
		}},
	{
		id: 'lat-pulldown-cable',
		name: 'Lat Pulldown (Cable)',
		bodyPart: 'back',
		equipment: 'cable',
		target: 'lats',
		secondaryMuscles: ['biceps', 'rhomboids', 'rear deltoids'],
		instructions: [
			'Sit at the lat pulldown machine and grip the bar wider than shoulder width.',
			'Pull the bar down to your upper chest.',
			'Slowly return the bar to the starting position.'
		]
	,
		de: {
			name: 'Latzug (Kabelzug)',
			instructions: [
			'An der Latzugmaschine sitzen und die Stange breiter als schulterbreit greifen.',
			'Die Stange zur oberen Brust ziehen.',
			'Die Stange langsam zurück in die Ausgangsposition führen.'
			]
		}},
	{
		id: 'seated-row-cable',
		name: 'Seated Row (Cable)',
		bodyPart: 'back',
		equipment: 'cable',
		target: 'lats',
		secondaryMuscles: ['rhomboids', 'biceps', 'rear deltoids'],
		instructions: [
			'Sit at the cable row machine with feet on the platform.',
			'Grip the handle and pull it towards your abdomen.',
			'Squeeze your shoulder blades together at the end of the movement.',
			'Slowly return to the starting position.'
		]
	,
		de: {
			name: 'Rudern sitzend (Kabelzug)',
			instructions: [
			'An der Kabelruder-Maschine sitzen, Füsse auf der Plattform.',
			'Den Griff fassen und zum Bauch ziehen.',
			'Die Schulterblätter am Ende der Bewegung zusammendrücken.',
			'Langsam in die Ausgangsposition zurückkehren.'
			]
		}},
	{
		id: 'dumbbell-row',
		name: 'One-Arm Row (Dumbbell)',
		bodyPart: 'back',
		equipment: 'dumbbell',
		target: 'lats',
		secondaryMuscles: ['rhomboids', 'rear deltoids', 'biceps', 'brachioradialis'],
		instructions: [
			'Place one knee and the hand on the same side on a bench, back flat and parallel to the floor. Hold a dumbbell in the other hand, arm hanging down.',
			'Pull the dumbbell up to your hip, keeping the elbow close to your body and the torso still.',
			'Lower the dumbbell back down with control.',
			'Finish your reps, then switch sides.'
		]
	,
		de: {
			name: 'Einarmiges Rudern (Kurzhantel)',
			instructions: [
			'Ein Knie und die Hand derselben Seite auf eine Bank stützen, Rücken flach und parallel zum Boden. In der anderen Hand eine Kurzhantel halten, der Arm hängt nach unten.',
			'Die Kurzhantel zur Hüfte ziehen, Ellbogen nah am Körper, der Rumpf bleibt still.',
			'Die Kurzhantel kontrolliert absenken.',
			'Nach allen Wiederholungen die Seite wechseln.'
			]
		}},
	{
		id: 't-bar-row',
		name: 'T-Bar Row',
		bodyPart: 'back',
		equipment: 'barbell',
		target: 'lats',
		secondaryMuscles: ['rhomboids', 'biceps', 'rear deltoids', 'traps'],
		instructions: [
			'Straddle the T-bar row machine or landmine attachment.',
			'Bend at the hips and grip the handle.',
			'Pull the weight towards your chest.',
			'Lower with control.'
		]
	,
		de: {
			name: 'T-Bar-Rudern',
			instructions: [
			'Über der T-Bar-Rudermaschine oder Landmine stehen.',
			'In der Hüfte beugen und den Griff fassen.',
			'Das Gewicht zur Brust ziehen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'incline-row-dumbbell',
		name: 'Incline Row (Dumbbell)',
		bodyPart: 'back',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'lats',
		secondaryMuscles: ['rhomboids', 'biceps', 'rear deltoids'],
		instructions: [
			'Lie face down on an incline bench set to about 30-45 degrees.',
			'Hold a dumbbell in each hand with arms hanging straight down.',
			'Row the dumbbells up to your sides, squeezing your shoulder blades together.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Schrägbank-Rudern (Kurzhantel)',
			instructions: [
			'Bäuchlings auf eine 30-45 Grad geneigte Schrägbank legen.',
			'Je eine Kurzhantel mit herabhängenden Armen halten.',
			'Die Kurzhanteln zu den Seiten rudern und die Schulterblätter zusammendrücken.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'face-pull-cable',
		name: 'Face Pull (Cable)',
		bodyPart: 'back',
		equipment: 'cable',
		target: 'rear deltoids',
		secondaryMuscles: ['rhomboids', 'traps', 'rotator cuff'],
		instructions: [
			'Set the cable to upper chest height with a rope attachment.',
			'Pull the rope towards your face, separating the ends.',
			'Squeeze your shoulder blades and externally rotate at the end.',
			'Slowly return to the starting position.'
		]
	,
		de: {
			name: 'Face Pull (Kabelzug)',
			instructions: [
			'Den Kabelzug auf obere Brusthöhe mit einem Seilaufsatz einstellen.',
			'Das Seil zum Gesicht ziehen und die Enden auseinanderführen.',
			'Die Schulterblätter zusammendrücken und am Ende aussenrotieren.',
			'Langsam in die Ausgangsposition zurückkehren.'
			]
		}},

	// === SHOULDERS ===
	{
		id: 'overhead-press-barbell',
		name: 'Overhead Press (Barbell)',
		bodyPart: 'shoulders',
		equipment: 'barbell',
		target: 'anterior deltoids',
		secondaryMuscles: ['triceps', 'lateral deltoids', 'traps'],
		instructions: [
			'Stand with feet shoulder-width apart, barbell at shoulder height.',
			'Press the bar overhead until arms are fully extended.',
			'Lower the bar back to shoulder height with control.'
		]
	,
		de: {
			name: 'Schulterdrücken (Langhantel)',
			instructions: [
			'Schulterbreit stehen, Langhantel auf Schulterhöhe.',
			'Die Stange über den Kopf drücken, bis die Arme vollständig gestreckt sind.',
			'Die Stange kontrolliert auf Schulterhöhe absenken.'
			]
		}},
	{
		id: 'overhead-press-dumbbell',
		name: 'Overhead Press (Dumbbell)',
		bodyPart: 'shoulders',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'anterior deltoids',
		secondaryMuscles: ['triceps', 'lateral deltoids', 'traps'],
		instructions: [
			'Sit or stand holding dumbbells at shoulder height.',
			'Press the dumbbells overhead until arms are fully extended.',
			'Lower the dumbbells back to shoulder height with control.'
		]
	,
		de: {
			name: 'Schulterdrücken (Kurzhantel)',
			instructions: [
			'Sitzend oder stehend Kurzhanteln auf Schulterhöhe halten.',
			'Die Kurzhanteln über den Kopf drücken, bis die Arme vollständig gestreckt sind.',
			'Die Kurzhanteln kontrolliert auf Schulterhöhe absenken.'
			]
		}},
	{
		id: 'lateral-raise-dumbbell',
		name: 'Lateral Raise (Dumbbell)',
		bodyPart: 'shoulders',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'lateral deltoids',
		secondaryMuscles: ['anterior deltoids', 'traps'],
		instructions: [
			'Stand with dumbbells at your sides.',
			'Raise the dumbbells out to the sides until arms are parallel to the floor.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Seitheben (Kurzhantel)',
			instructions: [
			'Mit Kurzhanteln an den Seiten stehen.',
			'Die Kurzhanteln seitlich anheben, bis die Arme parallel zum Boden sind.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'lateral-raise-cable',
		name: 'Lateral Raise (Cable)',
		bodyPart: 'shoulders',
		equipment: 'cable',
		target: 'lateral deltoids',
		secondaryMuscles: ['traps'],
		instructions: [
			'Stand sideways to a low cable pulley, gripping the handle with the far hand.',
			'Raise your arm out to the side until parallel to the floor.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Seitheben (Kabelzug)',
			instructions: [
			'Seitlich zu einem tiefen Kabelzug stehen, den Griff mit der entfernten Hand fassen.',
			'Den Arm seitlich anheben, bis er parallel zum Boden ist.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'front-raise-dumbbell',
		name: 'Front Raise (Dumbbell)',
		bodyPart: 'shoulders',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'anterior deltoids',
		secondaryMuscles: ['lateral deltoids'],
		instructions: [
			'Stand with dumbbells in front of your thighs.',
			'Raise one or both dumbbells to the front until arms are parallel to the floor.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Frontheben (Kurzhantel)',
			instructions: [
			'Mit Kurzhanteln vor den Oberschenkeln stehen.',
			'Eine oder beide Kurzhanteln nach vorne anheben, bis die Arme parallel zum Boden sind.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'reverse-fly-dumbbell',
		name: 'Reverse Fly (Dumbbell)',
		bodyPart: 'shoulders',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'rear deltoids',
		secondaryMuscles: ['rhomboids', 'traps'],
		instructions: [
			'Bend forward at the hips holding dumbbells.',
			'Raise the dumbbells out to the sides, squeezing shoulder blades together.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Reverse Fly (Kurzhantel)',
			instructions: [
			'In der Hüfte nach vorne beugen und Kurzhanteln halten.',
			'Die Kurzhanteln seitlich anheben und die Schulterblätter zusammendrücken.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'upright-row-barbell',
		name: 'Upright Row (Barbell)',
		bodyPart: 'shoulders',
		equipment: 'barbell',
		target: 'lateral deltoids',
		secondaryMuscles: ['anterior deltoids', 'traps', 'biceps'],
		instructions: [
			'Stand holding a barbell with a narrow grip in front of your thighs.',
			'Pull the bar up along your body to chin height, leading with the elbows.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Aufrechtes Rudern (Langhantel)',
			instructions: [
			'Mit engem Griff eine Langhantel vor den Oberschenkeln halten.',
			'Die Stange am Körper entlang bis zum Kinn hochziehen, Ellbogen führen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'shrug-barbell',
		name: 'Shrug (Barbell)',
		bodyPart: 'shoulders',
		equipment: 'barbell',
		target: 'traps',
		secondaryMuscles: [],
		instructions: [
			'Stand holding a barbell with arms extended.',
			'Shrug your shoulders straight up towards your ears.',
			'Hold briefly at the top, then lower with control.'
		]
	,
		de: {
			name: 'Schulterheben (Langhantel)',
			instructions: [
			'Stehend eine Langhantel mit gestreckten Armen halten.',
			'Die Schultern gerade nach oben zu den Ohren ziehen.',
			'Kurz oben halten, dann kontrolliert absenken.'
			]
		}},
	{
		id: 'shrug-dumbbell',
		name: 'Shrug (Dumbbell)',
		bodyPart: 'shoulders',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'traps',
		secondaryMuscles: [],
		instructions: [
			'Stand holding dumbbells at your sides.',
			'Shrug your shoulders straight up towards your ears.',
			'Hold briefly at the top, then lower with control.'
		]
	,
		de: {
			name: 'Schulterheben (Kurzhantel)',
			instructions: [
			'Stehend Kurzhanteln an den Seiten halten.',
			'Die Schultern gerade nach oben zu den Ohren ziehen.',
			'Kurz oben halten, dann kontrolliert absenken.'
			]
		}},

	// === ARMS — BICEPS ===
	{
		id: 'bicep-curl-barbell',
		name: 'Biceps Curl (Barbell)',
		bodyPart: 'arms',
		equipment: 'barbell',
		target: 'biceps',
		secondaryMuscles: ['forearms'],
		instructions: [
			'Stand holding a barbell with an underhand grip, arms extended.',
			'Curl the bar up towards your shoulders.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Bizepscurl (Langhantel)',
			instructions: [
			'Stehend eine Langhantel im Untergriff mit gestreckten Armen halten.',
			'Die Stange zu den Schultern curlen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'bicep-curl-dumbbell',
		name: 'Biceps Curl (Dumbbell)',
		bodyPart: 'arms',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'biceps',
		secondaryMuscles: ['forearms'],
		instructions: [
			'Stand holding dumbbells at your sides with palms facing forward.',
			'Curl the dumbbells up towards your shoulders.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Bizepscurl (Kurzhantel)',
			instructions: [
			'Stehend Kurzhanteln an den Seiten halten, Handflächen nach vorne.',
			'Die Kurzhanteln zu den Schultern curlen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'hammer-curl-dumbbell',
		name: 'Hammer Curl (Dumbbell)',
		bodyPart: 'arms',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'biceps',
		secondaryMuscles: ['brachioradialis', 'forearms'],
		instructions: [
			'Stand holding dumbbells at your sides with palms facing each other (neutral grip).',
			'Curl the dumbbells up towards your shoulders.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Hammercurl (Kurzhantel)',
			instructions: [
			'Stehend Kurzhanteln an den Seiten halten, Handflächen zueinander (Neutralgriff).',
			'Die Kurzhanteln zu den Schultern curlen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'preacher-curl-barbell',
		name: 'Preacher Curl (Barbell)',
		bodyPart: 'arms',
		equipment: 'barbell',
		target: 'biceps',
		secondaryMuscles: ['forearms'],
		instructions: [
			'Sit at a preacher bench with upper arms resting on the pad.',
			'Grip the barbell with an underhand grip.',
			'Curl the bar up, then lower with control.'
		]
	,
		de: {
			name: 'Preacher Curl (Langhantel)',
			instructions: [
			'An einer Preacher-Curl-Bank sitzen, Oberarme auf dem Polster.',
			'Die Langhantel im Untergriff greifen.',
			'Die Stange nach oben curlen, dann kontrolliert absenken.'
			]
		}},
	{
		id: 'concentration-curl-dumbbell',
		name: 'Concentration Curl (Dumbbell)',
		bodyPart: 'arms',
		equipment: 'dumbbell',
		target: 'biceps',
		secondaryMuscles: [],
		instructions: [
			'Sit on a bench, rest your elbow against the inside of your thigh.',
			'Curl the dumbbell up towards your shoulder.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Konzentrationscurl (Kurzhantel)',
			instructions: [
			'Auf einer Bank sitzen, den Ellbogen an die Innenseite des Oberschenkels stützen.',
			'Die Kurzhantel zur Schulter curlen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'cable-curl',
		name: 'Biceps Curl (Cable)',
		bodyPart: 'arms',
		equipment: 'cable',
		target: 'biceps',
		secondaryMuscles: ['forearms'],
		instructions: [
			'Stand facing a low cable pulley with a straight or EZ-bar attachment.',
			'Curl the bar up towards your shoulders.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Bizepscurl (Kabelzug)',
			instructions: [
			'Vor einem tiefen Kabelzug mit Stangen- oder SZ-Stangen-Aufsatz stehen.',
			'Die Stange zu den Schultern curlen.',
			'Kontrolliert absenken.'
			]
		}},

	// === ARMS — TRICEPS ===
	{
		id: 'tricep-pushdown-cable',
		name: 'Triceps Pushdown (Cable)',
		bodyPart: 'arms',
		equipment: 'cable',
		target: 'triceps',
		secondaryMuscles: [],
		instructions: [
			'Stand facing a high cable pulley with a straight bar or rope attachment.',
			'Push the bar down until arms are fully extended.',
			'Slowly return to the starting position.'
		]
	,
		de: {
			name: 'Trizepsdrücken (Kabelzug)',
			instructions: [
			'Vor einem hohen Kabelzug mit Stangen- oder Seilaufsatz stehen.',
			'Die Stange nach unten drücken, bis die Arme vollständig gestreckt sind.',
			'Langsam in die Ausgangsposition zurückkehren.'
			]
		}},
	{
		id: 'skullcrusher-dumbbell',
		name: 'Skullcrusher (Dumbbell)',
		bodyPart: 'arms',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'triceps',
		secondaryMuscles: [],
		instructions: [
			'Lie flat on a bench holding dumbbells with arms extended above your chest.',
			'Lower the dumbbells towards your forehead by bending at the elbows.',
			'Extend the arms back to the starting position.'
		]
	,
		de: {
			name: 'Stirndrücken (Kurzhantel)',
			instructions: [
			'Flach auf einer Bank liegen, Kurzhanteln mit gestreckten Armen über der Brust halten.',
			'Die Kurzhanteln durch Beugen der Ellbogen zur Stirn absenken.',
			'Die Arme zurück in die Ausgangsposition strecken.'
			]
		}},
	{
		id: 'skullcrusher-barbell',
		name: 'Skullcrusher (Barbell)',
		bodyPart: 'arms',
		equipment: 'barbell',
		target: 'triceps',
		secondaryMuscles: [],
		instructions: [
			'Lie flat on a bench holding a barbell with arms extended above your chest.',
			'Lower the bar towards your forehead by bending at the elbows.',
			'Extend the arms back to the starting position.'
		]
	,
		de: {
			name: 'Stirndrücken (Langhantel)',
			instructions: [
			'Flach auf einer Bank liegen, Langhantel mit gestreckten Armen über der Brust halten.',
			'Die Stange durch Beugen der Ellbogen zur Stirn absenken.',
			'Die Arme zurück in die Ausgangsposition strecken.'
			]
		}},
	{
		id: 'overhead-tricep-extension-dumbbell',
		name: 'Overhead Triceps Extension (Dumbbell)',
		bodyPart: 'arms',
		equipment: 'dumbbell',
		target: 'triceps',
		secondaryMuscles: [],
		instructions: [
			'Hold a dumbbell overhead with both hands.',
			'Lower the dumbbell behind your head by bending at the elbows.',
			'Extend back to the starting position.'
		]
	,
		de: {
			name: 'Trizepsdrücken über Kopf (Kurzhantel)',
			instructions: [
			'Eine Kurzhantel mit beiden Händen über dem Kopf halten.',
			'Die Kurzhantel durch Beugen der Ellbogen hinter den Kopf absenken.',
			'Zurück in die Ausgangsposition strecken.'
			]
		}},
	{
		id: 'tricep-dip',
		name: 'Triceps Dip',
		bodyPart: 'arms',
		equipment: 'body weight',
		target: 'triceps',
		secondaryMuscles: ['anterior deltoids', 'pectorals', 'lats', 'traps'],
		instructions: [
			'Grip the parallel bars and lift yourself up, keeping your torso upright.',
			'Lower your body by bending the elbows to about 90 degrees, keeping them close to your body.',
			'Push back up to the starting position.'
		]
	,
		de: {
			name: 'Dips (Trizeps)',
			instructions: [
			'Die Parallelbarren greifen und sich hochdrücken, Oberkörper aufrecht halten.',
			'Den Körper durch Beugen der Ellbogen auf etwa 90 Grad absenken, Ellbogen nah am Körper.',
			'Zurück in die Ausgangsposition drücken.'
			]
		}},
	{
		id: 'kickback-dumbbell',
		name: 'Kickback (Dumbbell)',
		bodyPart: 'arms',
		equipment: 'dumbbell',
		target: 'triceps',
		secondaryMuscles: [],
		instructions: [
			'Bend forward at the hips, upper arm parallel to the floor.',
			'Extend the dumbbell backwards until the arm is straight.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Kickback (Kurzhantel)',
			instructions: [
			'In der Hüfte nach vorne beugen, Oberarm parallel zum Boden.',
			'Die Kurzhantel nach hinten strecken, bis der Arm gerade ist.',
			'Kontrolliert absenken.'
			]
		}},

	// === LEGS ===
	{
		id: 'squat-barbell',
		name: 'Squat (Barbell)',
		bodyPart: 'legs',
		equipment: 'barbell',
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'hamstrings', 'core'],
		instructions: [
			'Position the barbell on your upper back (high bar) or rear deltoids (low bar).',
			'Stand with feet shoulder-width apart.',
			'Squat down until thighs are at least parallel to the floor.',
			'Drive through your heels to stand back up.'
		],
		imageUrl: "/fitness/squat-barbell/0.svg"

	,
		de: {
			name: 'Kniebeuge (Langhantel)',
			instructions: [
			'Die Langhantel auf dem oberen Rücken (High Bar) oder hinteren Deltamuskel (Low Bar) positionieren.',
			'Schulterbreit stehen.',
			'In die Hocke gehen, bis die Oberschenkel mindestens parallel zum Boden sind.',
			'Durch die Fersen nach oben drücken.'
			]
		}},
	{
		id: 'front-squat-barbell',
		name: 'Front Squat (Barbell)',
		bodyPart: 'legs',
		equipment: 'barbell',
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'core'],
		instructions: [
			'Position the barbell across the front of your shoulders.',
			'Squat down, keeping the elbows high and torso upright.',
			'Drive through your heels to stand back up.'
		]
	,
		de: {
			name: 'Frontkniebeuge (Langhantel)',
			instructions: [
			'Die Langhantel vorne auf den Schultern positionieren.',
			'In die Hocke gehen, Ellbogen hoch und Oberkörper aufrecht halten.',
			'Durch die Fersen nach oben drücken.'
			]
		}},
	{
		id: 'leg-press-machine',
		name: 'Leg Press (Machine)',
		bodyPart: 'legs',
		equipment: 'machine',
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'hamstrings'],
		instructions: [
			'Sit in the leg press machine with feet shoulder-width apart on the platform.',
			'Lower the platform by bending your knees to about 90 degrees.',
			'Push the platform back up without locking your knees.'
		]
	,
		de: {
			name: 'Beinpresse (Maschine)',
			instructions: [
			'In der Beinpresse sitzen, Füsse schulterbreit auf der Plattform.',
			'Die Plattform absenken, indem die Knie auf etwa 90 Grad gebeugt werden.',
			'Die Plattform zurückdrücken, ohne die Knie durchzustrecken.'
			]
		}},
	{
		id: 'lunge-dumbbell',
		name: 'Reverse Lunge (Dumbbell)',
		bodyPart: 'legs',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'hamstrings'],
		instructions: [
			'Stand holding dumbbells at your sides.',
			'Step back with one leg and lower your body until both knees are at 90 degrees.',
			'Push through your front foot back to the starting position, then switch legs.'
		]
	,
		de: {
			name: 'Ausfallschritt rückwärts (Kurzhantel)',
			instructions: [
			'Stehend Kurzhanteln an den Seiten halten.',
			'Mit einem Bein einen Schritt nach hinten machen und den Körper absenken, bis beide Knie 90 Grad gebeugt sind.',
			'Mit dem vorderen Fuss zurück in die Ausgangsposition drücken, dann das Bein wechseln.'
			]
		}},
	{
		id: 'jump-split-dumbbell',
		name: 'Jump Split (Dumbbell)',
		bodyPart: 'legs',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'hamstrings', 'calves', 'forearms'],
		exerciseType: 'PLYOMETRICS',
		instructions: [
			'Hold a light dumbbell in each hand, arms hanging at your sides. Start in a lunge, both knees bent to about 90 degrees and your back knee just above the floor.',
			'Jump up explosively with your core engaged. The dumbbells stay beside your body.',
			'Switch legs in the air, so that the back leg comes to the front.',
			'Land softly on the balls of your feet, sink straight into the next lunge and repeat, switching legs with every jump.'
		]
	,
		de: {
			name: 'Sprung-Ausfallschritt (Kurzhantel)',
			instructions: [
			'Halte in jeder Hand eine leichte Kurzhantel, die Arme hängen seitlich. Beginne im Ausfallschritt, beide Knie etwa 90 Grad gebeugt, das hintere Knie knapp über dem Boden.',
			'Springe explosiv nach oben, Rumpf angespannt. Die Hanteln bleiben neben dem Körper.',
			'Wechsle in der Luft die Beine, sodass das hintere Bein nach vorn kommt.',
			'Lande weich auf den Fussballen, gehe direkt in den nächsten Ausfallschritt und wiederhole mit Beinwechsel bei jedem Sprung.'
			]
		}},
	{
		id: 'bulgarian-split-squat-dumbbell',
		name: 'Bulgarian Split Squat (Dumbbell)',
		bodyPart: 'legs',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'hamstrings'],
		instructions: [
			'Stand with one foot on a bench behind you, holding dumbbells.',
			'Lower your body until the front thigh is parallel to the floor.',
			'Drive through the front heel to stand back up.'
		]
	,
		de: {
			name: 'Bulgarische Kniebeuge (Kurzhantel)',
			instructions: [
			'Mit einem Fuss auf einer Bank hinter sich stehen, Kurzhanteln halten.',
			'Den Körper absenken, bis der vordere Oberschenkel parallel zum Boden ist.',
			'Durch die vordere Ferse nach oben drücken.'
			]
		}},
	{
		id: 'leg-extension-machine',
		name: 'Leg Extension (Machine)',
		bodyPart: 'legs',
		equipment: 'machine',
		target: 'quadriceps',
		secondaryMuscles: [],
		instructions: [
			'Sit in the leg extension machine with the pad against your lower shins.',
			'Extend your legs until they are straight.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Beinstrecker (Maschine)',
			instructions: [
			'In der Beinstrecker-Maschine sitzen, Polster gegen die unteren Schienbeine.',
			'Die Beine strecken, bis sie gerade sind.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'leg-curl-machine',
		name: 'Leg Curl (Machine)',
		bodyPart: 'legs',
		equipment: 'machine',
		target: 'hamstrings',
		secondaryMuscles: ['calves'],
		instructions: [
			'Lie face down on the leg curl machine with the pad against the back of your ankles.',
			'Curl your legs up towards your glutes.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Beinbeuger (Maschine)',
			instructions: [
			'Bäuchlings auf die Beinbeuger-Maschine legen, Polster gegen die Rückseite der Knöchel.',
			'Die Beine zum Gesäss beugen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'romanian-deadlift-barbell',
		name: 'Romanian Deadlift (Barbell)',
		bodyPart: 'legs',
		equipment: 'barbell',
		target: 'hamstrings',
		secondaryMuscles: ['glutes', 'erector spinae'],
		instructions: [
			'Stand holding a barbell with an overhand grip.',
			'Hinge at the hips, pushing them back while keeping legs nearly straight.',
			'Lower the bar along your legs until you feel a stretch in the hamstrings.',
			'Drive the hips forward to return to standing.'
		]
	,
		de: {
			name: 'Rumänisches Kreuzheben (Langhantel)',
			instructions: [
			'Stehend eine Langhantel im Obergriff halten.',
			'In der Hüfte beugen, das Gesäss nach hinten schieben, Beine fast gestreckt lassen.',
			'Die Stange an den Beinen entlang absenken, bis eine Dehnung in den Beinbeugern spürbar ist.',
			'Die Hüfte nach vorne drücken, um wieder aufzustehen.'
			]
		}},
	{
		id: 'romanian-deadlift-dumbbell',
		name: 'Romanian Deadlift (Dumbbell)',
		bodyPart: 'legs',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'hamstrings',
		secondaryMuscles: ['glutes', 'erector spinae'],
		instructions: [
			'Stand holding dumbbells in front of your thighs.',
			'Hinge at the hips, pushing them back while keeping legs nearly straight.',
			'Lower the dumbbells along your legs until you feel a stretch in the hamstrings.',
			'Drive the hips forward to return to standing.'
		]
	,
		de: {
			name: 'Rumänisches Kreuzheben (Kurzhantel)',
			instructions: [
			'Stehend Kurzhanteln vor den Oberschenkeln halten.',
			'In der Hüfte beugen, das Gesäss nach hinten schieben, Beine fast gestreckt lassen.',
			'Die Kurzhanteln an den Beinen entlang absenken, bis eine Dehnung in den Beinbeugern spürbar ist.',
			'Die Hüfte nach vorne drücken, um wieder aufzustehen.'
			]
		}},
	{
		id: 'mountain-climber',
		name: 'Mountain Climber',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'abdominals',
		secondaryMuscles: ['hip flexors', 'anterior deltoids', 'quadriceps'],
		instructions: [
			'Start in a push-up position, hands under your shoulders and your body in a straight line.',
			'Pull one knee towards your chest without lifting your hips.',
			'Switch legs in a quick, steady rhythm. Keep your core engaged and your shoulders over your hands.'
		],
		de: {
			name: 'Mountain Climber',
			instructions: [
				'In der Liegestützposition starten, Hände unter den Schultern, der Körper bildet eine gerade Linie.',
				'Ein Knie zur Brust ziehen, ohne die Hüfte anzuheben.',
				'Die Beine in einem schnellen, gleichmässigen Rhythmus wechseln. Rumpf angespannt, Schultern über den Händen.'
			]
		}
	},
	{
		id: 'glute-bridge',
		name: 'Glute Bridge',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'glutes',
		secondaryMuscles: ['hamstrings', 'erector spinae'],
		instructions: [
			'Lie on your back with your knees bent and your feet flat on the floor, hip-width apart.',
			'Drive through your heels and lift your hips until your knees, hips and shoulders form a straight line.',
			'Squeeze your glutes briefly at the top without arching your lower back.',
			'Lower with control.'
		],
		de: {
			name: 'Beckenheben',
			instructions: [
				'Auf den Rücken legen, Knie gebeugt, Füsse hüftbreit flach auf dem Boden.',
				'Durch die Fersen drücken und die Hüfte anheben, bis Knie, Hüfte und Schultern eine gerade Linie bilden.',
				'Oben kurz das Gesäss anspannen, ohne ins Hohlkreuz zu gehen.',
				'Kontrolliert absenken.'
			]
		}
	},
	{
		id: 'kettlebell-swing',
		name: 'Kettlebell Swing',
		bodyPart: 'legs',
		equipment: 'kettlebell',
		target: 'glutes',
		secondaryMuscles: ['hamstrings', 'erector spinae', 'abdominals'],
		instructions: [
			'Stand with your feet a little wider than your shoulders, the kettlebell a short step in front of you.',
			'Hinge at the hips with a flat back, grip the kettlebell with both hands and swing it back between your legs.',
			'Snap your hips forward. The kettlebell floats up to chest height, your arms only guide it.',
			'Let it swing back down between your legs and go straight into the next repetition.'
		],
		de: {
			name: 'Kettlebell Swing',
			instructions: [
				'Etwas breiter als schulterbreit stehen, die Kettlebell einen kleinen Schritt vor dem Körper.',
				'Mit geradem Rücken in der Hüfte beugen, die Kettlebell mit beiden Händen greifen und zwischen den Beinen nach hinten schwingen.',
				'Die Hüfte explosiv nach vorne strecken. Die Kettlebell steigt bis auf Brusthöhe, die Arme führen sie nur.',
				'Zwischen den Beinen zurückschwingen lassen und direkt in die nächste Wiederholung gehen.'
			]
		}
	},
	{
		id: 'chest-press-machine',
		name: 'Chest Press (Machine)',
		bodyPart: 'chest',
		equipment: 'machine',
		target: 'pectorals',
		secondaryMuscles: ['anterior deltoids', 'triceps'],
		instructions: [
			'Set the seat so that the handles are level with the middle of your chest. Sit with your back against the pad.',
			'Push the handles forward until your arms are almost straight.',
			'Return slowly until you feel a light stretch in your chest, without putting the weight down.'
		],
		de: {
			name: 'Brustpresse (Maschine)',
			instructions: [
				'Den Sitz so einstellen, dass die Griffe auf Höhe der Brustmitte sind. Den Rücken ans Polster lehnen.',
				'Die Griffe nach vorne drücken, bis die Arme fast gestreckt sind.',
				'Langsam zurückführen, bis eine leichte Dehnung in der Brust spürbar ist, ohne das Gewicht abzusetzen.'
			]
		}
	},
	{
		id: 'chest-fly-machine',
		name: 'Chest Fly (Machine)',
		bodyPart: 'chest',
		equipment: 'machine',
		target: 'pectorals',
		secondaryMuscles: ['anterior deltoids'],
		instructions: [
			'Sit with your back against the pad, the handles at chest height and your elbows slightly bent.',
			'Bring the handles together in front of your chest in a wide arc.',
			'Squeeze your chest briefly, then open your arms slowly until they are level with your body.'
		],
		de: {
			name: 'Butterfly (Maschine)',
			instructions: [
				'Den Rücken ans Polster lehnen, die Griffe auf Brusthöhe, Ellbogen leicht gebeugt.',
				'Die Griffe in einem weiten Bogen vor der Brust zusammenführen.',
				'Die Brust kurz anspannen, dann die Arme langsam öffnen, bis sie auf Höhe des Körpers sind.'
			]
		}
	},
	{
		id: 'hip-abduction-machine',
		name: 'Hip Abduction (Machine)',
		bodyPart: 'legs',
		equipment: 'machine',
		target: 'glutes',
		secondaryMuscles: [],
		instructions: [
			'Sit with your back against the pad and the pads on the outside of your knees.',
			'Push your knees apart as far as is comfortable.',
			'Hold briefly, then bring your knees back together slowly, without letting the weight drop.'
		],
		de: {
			name: 'Abduktoren (Maschine)',
			instructions: [
				'Den Rücken ans Polster lehnen, die Beinpolster liegen aussen an den Knien.',
				'Die Knie so weit wie angenehm nach aussen drücken.',
				'Kurz halten, dann die Knie langsam zusammenführen, ohne das Gewicht fallen zu lassen.'
			]
		}
	},
	{
		id: 'hip-thrust-barbell',
		name: 'Hip Thrust (Barbell)',
		bodyPart: 'legs',
		equipment: 'barbell',
		target: 'glutes',
		secondaryMuscles: ['hamstrings'],
		instructions: [
			'Sit on the floor with your upper back against a bench, barbell over your hips.',
			'Drive through your heels to lift your hips until your body forms a straight line.',
			'Squeeze your glutes at the top.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Hip Thrust (Langhantel)',
			instructions: [
			'Auf dem Boden sitzen, oberer Rücken an einer Bank, Langhantel über der Hüfte.',
			'Durch die Fersen drücken und die Hüfte anheben, bis der Körper eine gerade Linie bildet.',
			'Den Gesässmuskel oben anspannen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'calf-raise-machine',
		name: 'Calf Raise (Machine)',
		bodyPart: 'legs',
		equipment: 'machine',
		target: 'calves',
		secondaryMuscles: [],
		instructions: [
			'Stand on the machine platform with the balls of your feet on the edge.',
			'Lower your heels as far as comfortable.',
			'Push up onto your toes as high as possible.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Wadenheben (Maschine)',
			instructions: [
			'Auf der Maschinenplattform stehen, Fussballen auf der Kante.',
			'Die Fersen so weit wie möglich absenken.',
			'Auf die Zehenspitzen drücken, so hoch wie möglich.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'calf-raise-standing',
		name: 'Standing Calf Raise (Dumbbell)',
		bodyPart: 'legs',
		equipment: 'dumbbell',
		target: 'calves',
		secondaryMuscles: [],
		instructions: [
			'Stand on a step with the balls of your feet on the edge. Hold a dumbbell in front of you in one hand and keep your balance with the other, for example on a rack or a wall.',
			'Lower your heels below the step until you feel a stretch in your calves.',
			'Push up onto your toes as high as possible and hold briefly.',
			'Lower with control. Switch hands from set to set. It also works without a weight.'
		]
	,
		de: {
			name: 'Wadenheben stehend (Kurzhantel)',
			instructions: [
			'Mit den Fussballen auf der Kante einer Stufe stehen. In einer Hand eine Kurzhantel vor dem Körper halten, mit der anderen das Gleichgewicht sichern, zum Beispiel an einem Rack oder einer Wand.',
			'Die Fersen unter die Stufe absenken, bis die Waden gedehnt werden.',
			'Auf die Zehenspitzen drücken, so hoch wie möglich, und kurz halten.',
			'Kontrolliert absenken. Die Hand von Satz zu Satz wechseln. Geht auch ohne Gewicht.'
		]
		}},
	{
		id: 'nordic-hamstring-curl',
		name: 'Nordic Hamstring Curl',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'hamstrings',
		secondaryMuscles: ['glutes', 'calves'],
		instructions: [
			'Kneel on a pad with your ankles secured under a sturdy object or by a partner.',
			'Keep your body straight from knees to head.',
			'Slowly lower yourself forward by extending at the knees, resisting with your hamstrings.',
			'Lower as far as you can control, then push off the ground lightly to return to the start.'
		]
	,
		de: {
			name: 'Nordic Hamstring Curl',
			instructions: [
			'Auf einem Polster knien, Knöchel unter einem festen Gegenstand oder von einem Partner gesichert.',
			'Den Körper von den Knien bis zum Kopf gerade halten.',
			'Sich langsam nach vorne absenken, indem die Knie gestreckt werden, mit den Beinbeugern abbremsen.',
			'So weit wie kontrollierbar absenken, dann leicht vom Boden abdrücken, um zurückzukehren.'
			]
		}},
	{
		id: 'goblet-squat-dumbbell',
		name: 'Goblet Squat (Dumbbell)',
		bodyPart: 'legs',
		equipment: 'dumbbell',
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'core'],
		instructions: [
			'Hold a dumbbell vertically at chest level.',
			'Squat down, keeping the torso upright.',
			'Drive through your heels to stand back up.'
		]
	,
		de: {
			name: 'Goblet Squat (Kurzhantel)',
			instructions: [
			'Eine Kurzhantel senkrecht auf Brusthöhe halten.',
			'In die Hocke gehen, Oberkörper aufrecht halten.',
			'Durch die Fersen nach oben drücken.'
			]
		}},
	{
		id: 'hack-squat-machine',
		name: 'Hack Squat (Machine)',
		bodyPart: 'legs',
		equipment: 'machine',
		target: 'quadriceps',
		secondaryMuscles: ['glutes', 'hamstrings'],
		instructions: [
			'Position yourself in the hack squat machine with shoulders against the pads.',
			'Lower the platform by bending your knees.',
			'Push back up without locking your knees.'
		]
	,
		de: {
			name: 'Hackenschmidt-Kniebeuge (Maschine)',
			instructions: [
			'In der Hackenschmidt-Maschine positionieren, Schultern gegen die Polster.',
			'Die Plattform durch Beugen der Knie absenken.',
			'Zurückdrücken, ohne die Knie durchzustrecken.'
			]
		}},

	// === CORE ===
	{
		id: 'plank',
		name: 'Plank',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'abdominals',
		metrics: ['duration'],
		secondaryMuscles: ['obliques', 'erector spinae'],
		instructions: [
			'Start in a forearm plank position with elbows under shoulders.',
			'Keep your body in a straight line from head to heels.',
			'Hold the position for the desired duration.'
		]
	,
		de: {
			name: 'Unterarmstütz',
			instructions: [
			'In einer Unterarmstütz-Position starten, Ellbogen unter den Schultern.',
			'Den Körper in einer geraden Linie von Kopf bis Ferse halten.',
			'Die Position für die gewünschte Dauer halten.'
			]
		}},
	{
		id: 'decline-crunch',
		name: 'Decline Crunch',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'abdominals',
		secondaryMuscles: ['hip flexors'],
		instructions: [
			'Lie on a decline bench with your feet secured under the pads.',
			'Place hands behind your head or across your chest.',
			'Curl your upper body up towards your knees.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Negativbank-Crunch',
			instructions: [
			'Auf einer Negativbank liegen, Füsse unter den Polstern gesichert.',
			'Hände hinter den Kopf oder vor die Brust legen.',
			'Den Oberkörper zu den Knien aufrollen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'flat-leg-raise',
		name: 'Flat Leg Raise',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'abdominals',
		secondaryMuscles: ['hip flexors'],
		instructions: [
			'Lie flat on a bench or the floor with legs extended.',
			'Place hands at your sides or under your hips for support.',
			'Raise your legs until they are perpendicular to the floor.',
			'Lower with control without letting your feet touch the floor.'
		]
	,
		de: {
			name: 'Beinheben liegend',
			instructions: [
			'Flach auf einer Bank oder dem Boden liegen, Beine gestreckt.',
			'Hände seitlich oder unter die Hüften legen.',
			'Die Beine anheben, bis sie senkrecht zum Boden stehen.',
			'Kontrolliert absenken, ohne die Füsse den Boden berühren zu lassen.'
			]
		}},
	{
		id: 'crunch',
		name: 'Crunch',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'abdominals',
		secondaryMuscles: [],
		instructions: [
			'Lie on your back with knees bent and feet flat on the floor.',
			'Place hands behind your head or across your chest.',
			'Curl your upper body towards your knees.',
			'Lower with control.'
		]
	,
		de: {
			name: 'Crunch',
			instructions: [
			'Auf dem Rücken liegen, Knie gebeugt, Füsse flach auf dem Boden.',
			'Hände hinter den Kopf oder vor die Brust legen.',
			'Den Oberkörper zu den Knien aufrollen.',
			'Kontrolliert absenken.'
			]
		}},
	{
		id: 'hanging-leg-raise',
		name: 'Hanging Leg Raise',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'abdominals',
		secondaryMuscles: ['hip flexors'],
		instructions: [
			'Hang from a pull-up bar with arms extended.',
			'Raise your legs, straight and together, until they are parallel to the floor (or higher).',
			'Hold briefly, then lower with control, without swinging.'
		]
	,
		de: {
			name: 'Beinheben hängend',
			instructions: [
			'An einer Klimmzugstange mit gestreckten Armen hängen.',
			'Die Beine gestreckt und zusammen anheben, bis sie parallel zum Boden sind (oder höher).',
			'Kurz halten, dann kontrolliert und ohne Schwung absenken.'
			]
		}},
	{
		id: 'cable-crunch',
		name: 'Crunch (Cable)',
		bodyPart: 'core',
		equipment: 'cable',
		target: 'abdominals',
		secondaryMuscles: [],
		instructions: [
			'Kneel in front of a high cable pulley with a rope attachment.',
			'Hold the rope behind your head.',
			'Crunch down, bringing your elbows towards your knees.',
			'Return to the starting position with control.'
		]
	,
		de: {
			name: 'Crunch (Kabelzug)',
			instructions: [
			'Vor einem hohen Kabelzug mit Seilaufsatz knien.',
			'Das Seil hinter dem Kopf halten.',
			'Nach unten crunchen, Ellbogen Richtung Knie führen.',
			'Kontrolliert in die Ausgangsposition zurückkehren.'
			]
		}},
	{
		id: 'russian-twist',
		name: 'Russian Twist',
		bodyPart: 'core',
		equipment: 'body weight',
		target: 'obliques',
		secondaryMuscles: ['abdominals'],
		instructions: [
			'Sit on the floor with knees bent, lean back slightly.',
			'Rotate your torso from side to side.',
			'Optionally hold a weight for added resistance.'
		]
	,
		de: {
			name: 'Russian Twist',
			instructions: [
			'Auf dem Boden sitzen, Knie gebeugt, leicht nach hinten lehnen.',
			'Den Oberkörper von Seite zu Seite rotieren.',
			'Optional ein Gewicht für zusätzlichen Widerstand halten.'
			]
		}},
	{
		id: 'ab-wheel-rollout',
		name: 'Ab Wheel Rollout',
		bodyPart: 'core',
		equipment: 'other',
		target: 'abdominals',
		secondaryMuscles: ['erector spinae', 'lats'],
		instructions: [
			'Kneel on the floor holding an ab wheel.',
			'Roll the wheel forward, extending your body as far as possible.',
			'Use your core to pull back to the starting position.'
		]
	,
		de: {
			name: 'Ab-Wheel-Rollout',
			instructions: [
			'Auf dem Boden kniend ein Ab-Wheel halten.',
			'Das Rad nach vorne rollen und den Körper so weit wie möglich strecken.',
			'Mit der Rumpfmuskulatur zurück in die Ausgangsposition ziehen.'
			]
		}},

	// === CARDIO / FULL BODY ===
	{
		id: 'running',
		name: 'Running',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'calves', 'glutes'],
		instructions: ['Run at a steady pace for the desired duration or distance.']
	,
		de: {
			name: 'Laufen',
			instructions: [
			'In einem gleichmässigen Tempo für die gewünschte Dauer oder Distanz laufen.'
			]
		}},
	{
		id: 'walking',
		name: 'Walking',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'calves', 'glutes'],
		instructions: ['Walk at a brisk pace for the desired duration or distance.']
	,
		de: {
			name: 'Gehen',
			instructions: [
			'In zügigem Tempo für die gewünschte Dauer oder Distanz gehen.'
			]
		}},
	{
		id: 'cycling-indoor',
		name: 'Cycling (Indoor)',
		bodyPart: 'cardio',
		equipment: 'machine',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'calves'],
		instructions: [
			'Sit on the bike, place your feet on the pedals and hold the handlebars loosely.',
			'Set the resistance, starting low.',
			'Pedal at a steady pace for the desired duration or distance, back straight and core engaged.',
			'Slow down gradually at the end to cool down.'
		]
	,
		de: {
			name: 'Radfahren (Indoor)',
			instructions: [
			'Auf den Sattel setzen, Füsse auf die Pedale stellen und den Lenker locker greifen.',
			'Den Widerstand einstellen, niedrig beginnen.',
			'In gleichmässigem Tempo für die gewünschte Dauer oder Distanz treten, Rücken gerade, Rumpf angespannt.',
			'Am Ende das Tempo langsam drosseln.'
			]
		}},
	{
		id: 'cycling-outdoor',
		name: 'Cycling (Outdoor)',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'calves', 'glutes'],
		instructions: ['Cycle outdoors at a steady pace for the desired duration or distance.']
	,
		de: {
			name: 'Radfahren (Outdoor)',
			instructions: [
			'Im Freien in einem gleichmässigen Tempo für die gewünschte Dauer oder Distanz fahren.'
			]
		}},
	{
		id: 'swimming',
		name: 'Swimming',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['lats', 'shoulders', 'core', 'quadriceps'],
		instructions: ['Swim laps at a steady pace using your preferred stroke.']
	,
		de: {
			name: 'Schwimmen',
			instructions: [
			'Bahnen in einem gleichmässigen Tempo im bevorzugten Schwimmstil schwimmen.'
			]
		}},
	{
		id: 'rowing-machine',
		name: 'Rowing Machine',
		bodyPart: 'cardio',
		equipment: 'machine',
		target: 'cardiovascular system',
		secondaryMuscles: ['lats', 'biceps', 'quadriceps', 'core'],
		instructions: [
			'Sit at the rowing machine and strap your feet in.',
			'Drive with your legs first, then pull the handle to your lower chest.',
			'Return to the starting position by extending arms, then bending knees.'
		]
	,
		de: {
			name: 'Rudergerät',
			instructions: [
			'Am Rudergerät sitzen und die Füsse befestigen.',
			'Zuerst mit den Beinen drücken, dann den Griff zur unteren Brust ziehen.',
			'In die Ausgangsposition zurückkehren: Arme strecken, dann Knie beugen.'
			]
		}},
	{
		id: 'rowing-outdoor',
		name: 'Rowing (Outdoor)',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['lats', 'biceps', 'quadriceps', 'core', 'shoulders'],
		instructions: ['Row on water at a steady pace for the desired duration or distance.']
	,
		de: {
			name: 'Rudern (Outdoor)',
			instructions: [
			'Auf dem Wasser in einem gleichmässigen Tempo für die gewünschte Dauer oder Distanz rudern.'
			]
		}},
	{
		id: 'hiking',
		name: 'Hiking',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'calves', 'glutes', 'core'],
		instructions: ['Hike at a steady pace on trails or uneven terrain.']
	,
		de: {
			name: 'Wandern',
			instructions: [
			'In einem gleichmässigen Tempo auf Wegen oder unebenem Gelände wandern.'
			]
		}},
	{
		id: 'elliptical',
		name: 'Elliptical',
		bodyPart: 'cardio',
		equipment: 'machine',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'],
		instructions: [
			'Step onto the pedals and hold the handles. Set resistance and incline, starting low.',
			'Move the pedals in a smooth, gliding motion at a steady pace.',
			'Push and pull the moving handles to work your arms too. Keep your back straight and your core engaged.',
			'Slow down gradually at the end to cool down.'
		]
	,
		de: {
			name: 'Crosstrainer',
			instructions: [
			'Auf die Pedale steigen und die Griffe halten. Widerstand und Steigung einstellen, niedrig beginnen.',
			'Die Pedale in einer gleichmässigen, gleitenden Bewegung in konstantem Tempo treten.',
			'Die beweglichen Griffe schieben und ziehen, um die Arme mitzutrainieren. Rücken gerade, Rumpf angespannt.',
			'Am Ende das Tempo langsam drosseln.'
			]
		}},
	{
		id: 'stair-climber',
		name: 'Stair Climber',
		bodyPart: 'cardio',
		equipment: 'machine',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'],
		instructions: ['Climb at a steady pace on the stair climber for the desired duration.']
	,
		de: {
			name: 'Treppensteiger',
			instructions: [
			'In einem gleichmässigen Tempo auf dem Treppensteiger für die gewünschte Dauer steigen.'
			]
		}},
	{
		id: 'jump-rope',
		name: 'Jump Rope',
		bodyPart: 'cardio',
		equipment: 'body weight',
		metrics: ['duration', 'reps', 'rpe'],
		target: 'cardiovascular system',
		secondaryMuscles: ['calves', 'shoulders', 'forearms', 'core'],
		instructions: ['Jump rope at a steady pace, landing lightly on the balls of your feet.']
	,
		de: {
			name: 'Seilspringen',
			instructions: [
			'In einem gleichmässigen Tempo Seil springen, leicht auf den Fussballen landen.'
			]
		}},

	// === ADDITIONAL COMPOUND MOVEMENTS ===
	{
		id: 'clean-and-press-barbell',
		name: 'Clean and Press (Barbell)',
		bodyPart: 'shoulders',
		equipment: 'barbell',
		target: 'anterior deltoids',
		secondaryMuscles: ['traps', 'quadriceps', 'glutes', 'core'],
		instructions: [
			'Start with the barbell on the floor.',
			'Pull the bar explosively to your shoulders (clean).',
			'Press the bar overhead.',
			'Lower back to shoulders, then to the floor.'
		]
	,
		de: {
			name: 'Umsetzen und Drücken (Langhantel)',
			instructions: [
			'Mit der Langhantel auf dem Boden beginnen.',
			'Die Stange explosiv zu den Schultern ziehen (Umsetzen).',
			'Die Stange über den Kopf drücken.',
			'Zurück zu den Schultern senken, dann zum Boden.'
			]
		}},
	{
		id: 'farmers-walk',
		name: "Farmer's Walk",
		bodyPart: 'core',
		equipment: 'dumbbell',
		bilateral: true,
		target: 'forearms',
		secondaryMuscles: ['traps', 'core', 'grip'],
		instructions: [
			'Hold heavy dumbbells or farmer walk handles at your sides.',
			'Walk with controlled steps for the desired distance or duration.',
			'Keep your core tight and shoulders back.'
		]
	,
		de: {
			name: 'Farmer\'s Walk',
			instructions: [
			'Schwere Kurzhanteln oder Farmer-Walk-Griffe an den Seiten halten.',
			'Mit kontrollierten Schritten für die gewünschte Distanz oder Dauer gehen.',
			'Die Rumpfmuskulatur anspannen und die Schultern zurückziehen.'
			]
		}},

	// ── Stretching ──────────────────────────────────────────────
	{
		id: 'neck-circle-stretch',
		name: 'Neck Circle Stretch',
		bodyPart: 'shoulders',
		equipment: 'body weight',
		target: 'neck',
		secondaryMuscles: ['traps'],
		instructions: [
			'Tilt your head slowly towards your right shoulder, ear towards shoulder, hold for a few seconds.',
			'Roll your head forward to your chest and continue to the left shoulder.',
			'Continue the circular motion, rolling your head back and returning to the right side.',
			'Repeat in both directions for the desired number of repetitions.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Nackenkreisen',
			instructions: [
				'Neige den Kopf langsam zur rechten Schulter, Ohr Richtung Schulter, halte einige Sekunden.',
				'Rolle den Kopf langsam nach vorn zur Brust und weiter zur linken Schulter.',
				'Setze die Kreisbewegung fort, indem du den Kopf nach hinten und zurück zur rechten Seite führst.',
				'Wiederhole in beide Richtungen für die gewünschte Anzahl.'
			]
		}
	},
	{
		id: 'side-push-neck-stretch',
		name: 'Side Push Neck Stretch',
		bodyPart: 'shoulders',
		equipment: 'body weight',
		target: 'neck',
		secondaryMuscles: ['traps'],
		instructions: [
			'Sit or stand with a straight spine.',
			'Place your right hand on the left side of your head.',
			'Gently pull your head towards your right shoulder until you feel a stretch on the left side of your neck.',
			'Hold for 20–30 seconds, then repeat on the other side.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Seitliche Nackendehnung mit Druck',
			instructions: [
				'Sitze oder stehe aufrecht.',
				'Lege die rechte Hand auf die linke Kopfseite.',
				'Ziehe den Kopf sanft zur rechten Schulter, bis du eine Dehnung auf der linken Nackenseite spürst.',
				'Halte 20–30 Sekunden, dann wiederhole auf der anderen Seite.'
			]
		}
	},
	{
		id: 'seated-shoulder-flexor-stretch-bent-knee',
		name: 'Seated Shoulder Flexor Stretch with Bent Knees',
		bodyPart: 'shoulders',
		equipment: 'body weight',
		target: 'deltoids',
		secondaryMuscles: ['chest', 'biceps'],
		instructions: [
			'Sit on the floor with knees bent and feet flat.',
			'Place your hands behind you, fingers pointing away.',
			'Slowly slide your hips forward until you feel a stretch in the front of your shoulders.',
			'Hold for 20–30 seconds.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Schulterdehnung sitzend mit gebeugten Knien',
			instructions: [
				'Setze dich auf den Boden, Knie gebeugt, Füsse flach.',
				'Hände hinter dem Körper aufsetzen, Finger zeigen weg.',
				'Schiebe die Hüfte langsam nach vorn, bis du eine Dehnung in den vorderen Schultern spürst.',
				'Halte 20–30 Sekunden.'
			]
		}
	},
	{
		id: 'shoulder-stretch-behind-back',
		name: 'Shoulder Stretch behind the Back',
		bodyPart: 'shoulders',
		equipment: 'body weight',
		target: 'deltoids',
		secondaryMuscles: ['traps', 'triceps'],
		instructions: [
			'Stand upright and reach one arm behind your back from below.',
			'Reach the other arm over your shoulder from above.',
			'Try to clasp your fingers together behind your back.',
			'Hold for 20–30 seconds, then switch sides.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Schulterdehnung hinter dem Rücken',
			instructions: [
				'Stehe aufrecht und führe einen Arm von unten hinter den Rücken.',
				'Führe den anderen Arm von oben über die Schulter.',
				'Versuche, die Finger hinter dem Rücken zu verschränken.',
				'Halte 20–30 Sekunden, dann wechsle die Seite.'
			]
		}
	},
	{
		id: 'elbows-back-stretch',
		name: 'Elbows Back Stretch',
		bodyPart: 'chest',
		equipment: 'body weight',
		target: 'pectorals',
		secondaryMuscles: ['deltoids', 'biceps'],
		instructions: [
			'Stand upright with arms at your sides.',
			'Bend your elbows and pull them back behind you, squeezing your shoulder blades together.',
			'Hold the stretch for 20–30 seconds.',
			'Release and repeat.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Ellbogen-Rückdehnung',
			instructions: [
				'Stehe aufrecht, Arme an den Seiten.',
				'Beuge die Ellbogen und ziehe sie nach hinten, Schulterblätter zusammendrücken.',
				'Halte die Dehnung 20–30 Sekunden.',
				'Lösen und wiederholen.'
			]
		}
	},
	{
		id: 'back-pec-stretch',
		name: 'Back Pec Stretch',
		bodyPart: 'chest',
		equipment: 'body weight',
		target: 'pectorals',
		secondaryMuscles: ['deltoids'],
		instructions: [
			'Extend your arms behind your back and interlace your fingers.',
			'Slowly raise your arms while pushing your chest out and keeping your chin up, until you feel a stretch in your shoulders and chest.',
			'Hold this position for about 20–30 seconds, breathing deeply and evenly.',
			'Slowly lower your arms and relax before repeating.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Rücken-Brust-Dehnung',
			instructions: [
				'Strecke die Arme hinter dem Rücken aus und verschränke die Finger.',
				'Hebe die Arme langsam an, während du die Brust rausstreckst und das Kinn oben hältst.',
				'Halte diese Position etwa 20–30 Sekunden und atme tief und gleichmässig.',
				'Senke die Arme langsam wieder ab und entspanne.'
			]
		}
	},
	{
		id: 'cow-stretch',
		name: 'Cat-Cow Stretch',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'spine',
		secondaryMuscles: ['abdominals', 'hip flexors'],
		instructions: [
			'Start on all fours with wrists under shoulders and knees under hips.',
			'Inhale and drop your belly towards the floor, arching your back and lifting your head.',
			'Exhale and round your spine towards the ceiling, tucking your chin.',
			'Alternate between the two positions for the desired duration.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Katze-Kuh-Dehnung',
			instructions: [
				'Beginne im Vierfüsslerstand, Handgelenke unter den Schultern, Knie unter der Hüfte.',
				'Einatmen: Bauch Richtung Boden senken, Rücken durchhängen lassen, Kopf heben.',
				'Ausatmen: Wirbelsäule zur Decke runden, Kinn zur Brust.',
				'Wechsle zwischen beiden Positionen für die gewünschte Dauer.'
			]
		}
	},
	{
		id: 'thoracic-bridge',
		name: 'Thoracic Bridge',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'spine',
		secondaryMuscles: ['deltoids', 'glutes', 'hip flexors'],
		instructions: [
			'Sit on the floor with knees bent, feet flat, and hands behind you.',
			'Lift your hips up and rotate your torso, reaching one arm over and across your body.',
			'Return to the starting position and repeat on the other side.',
			'Continue alternating for the desired duration.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Thorakale Brücke',
			instructions: [
				'Setze dich auf den Boden, Knie gebeugt, Füsse flach, Hände hinter dem Körper.',
				'Hebe die Hüfte und rotiere den Oberkörper, strecke einen Arm über den Körper.',
				'Zurück in die Ausgangsposition und auf der anderen Seite wiederholen.',
				'Wechsle für die gewünschte Dauer ab.'
			]
		}
	},
	{
		id: 'butterfly-yoga-pose',
		name: 'Butterfly Yoga Pose',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'adductors',
		secondaryMuscles: ['glutes', 'hip flexors'],
		instructions: [
			'Sit on the floor with your back straight.',
			'Bring the soles of your feet together and let your knees fall out to the sides.',
			'Hold your feet with your hands and gently press your knees towards the floor.',
			'Hold for 30–60 seconds, breathing deeply.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Schmetterlingssitz (Baddha Konasana)',
			instructions: [
				'Setze dich mit geradem Rücken auf den Boden.',
				'Bringe die Fusssohlen zusammen und lasse die Knie nach aussen fallen.',
				'Halte die Füsse mit den Händen und drücke die Knie sanft Richtung Boden.',
				'Halte 30–60 Sekunden und atme tief.'
			]
		}
	},
	{
		id: 'seated-single-leg-hamstring-stretch',
		name: 'Seated Single-Leg Hamstring Stretch',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'hamstrings',
		secondaryMuscles: ['calves', 'glutes'],
		instructions: [
			'Sit on the floor with one leg extended and the other bent with the sole against your inner thigh.',
			'Reach forward towards the toes of your extended leg.',
			'Hold the stretch for 20–30 seconds.',
			'Switch legs and repeat.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Einbeinige Hamstring-Dehnung sitzend',
			instructions: [
				'Setze dich auf den Boden, ein Bein gestreckt, das andere gebeugt mit der Sohle am Innenschenkel.',
				'Beuge dich nach vorn Richtung Zehen des gestreckten Beins.',
				'Halte die Dehnung 20–30 Sekunden.',
				'Beine wechseln und wiederholen.'
			]
		}
	},
	{
		id: 'kneeling-toe-up-hamstring-stretch',
		name: 'Kneeling Toe-Up Hamstring Stretch',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'hamstrings',
		secondaryMuscles: ['calves'],
		instructions: [
			'Kneel on one knee with the other leg extended in front, toes pointing up.',
			'Keep your back straight and lean forward from the hips.',
			'You should feel a stretch along the back of your extended leg.',
			'Hold for 20–30 seconds, then switch sides.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Hamstring-Dehnung kniend mit angezogenen Zehen',
			instructions: [
				'Knie auf einem Knie, das andere Bein nach vorn gestreckt, Zehen zeigen nach oben.',
				'Halte den Rücken gerade und lehne dich aus der Hüfte nach vorn.',
				'Du solltest eine Dehnung an der Rückseite des gestreckten Beins spüren.',
				'Halte 20–30 Sekunden, dann Seite wechseln.'
			]
		}
	},
	{
		id: 'side-lunge-stretch',
		name: 'Side Lunge Stretch',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'adductors',
		secondaryMuscles: ['quads', 'glutes', 'hamstrings'],
		instructions: [
			'Stand with feet wide apart.',
			'Shift your weight to one side, bending that knee while keeping the other leg straight.',
			'Keep your back straight and chest up.',
			'Hold for 20–30 seconds, then switch sides.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Seitliche Ausfallschritt-Dehnung',
			instructions: [
				'Stehe mit weit auseinander stehenden Füssen.',
				'Verlagere das Gewicht auf eine Seite, beuge das Knie, das andere Bein bleibt gestreckt.',
				'Halte den Rücken gerade und die Brust oben.',
				'Halte 20–30 Sekunden, dann Seite wechseln.'
			]
		}
	},
	{
		id: 'lying-lower-back-stretch',
		name: 'Lying Lower Back Stretch',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'spine',
		secondaryMuscles: ['glutes', 'abdominals'],
		instructions: [
			'Lie on your back with both knees bent.',
			'Gently pull both knees towards your chest with your hands. For a gentler version, pull one knee at a time and leave the other leg flat on the floor.',
			'Hold the position for 20–30 seconds, breathing deeply.',
			'Release slowly and repeat.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Dehnung des unteren Rückens liegend',
			instructions: [
			'Lege dich auf den Rücken, beide Knie gebeugt.',
			'Ziehe beide Knie sanft mit den Händen zur Brust. Sanfter geht es mit einem Knie nach dem anderen, das andere Bein bleibt flach am Boden.',
			'Halte die Position 20–30 Sekunden und atme tief.',
			'Langsam lösen und wiederholen.'
			]
		}
	},
	{
		id: 'calf-stretch-wall',
		name: 'Calf Stretch against Wall',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'calves',
		secondaryMuscles: ['achilles tendon'],
		instructions: [
			'Stand facing a wall with your hands against it at shoulder height.',
			'Step one foot back, keeping it straight with the heel on the ground.',
			'Lean into the wall until you feel a stretch in your back calf.',
			'Hold for 20–30 seconds, then switch legs.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Wadendehnung an der Wand',
			instructions: [
				'Stehe mit Blick zur Wand, Hände auf Schulterhöhe an der Wand.',
				'Einen Fuss nach hinten stellen, Bein gestreckt, Ferse am Boden.',
				'Lehne dich zur Wand, bis du eine Dehnung in der hinteren Wade spürst.',
				'Halte 20–30 Sekunden, dann Bein wechseln.'
			]
		}
	},
	{
		id: 'elbow-flexor-stretch',
		name: 'Elbow Flexor Stretch',
		bodyPart: 'arms',
		equipment: 'body weight',
		target: 'biceps',
		secondaryMuscles: ['forearms'],
		instructions: [
			'Extend one arm in front of you with the palm facing up.',
			'Use your other hand to gently press the fingers of the extended arm downward.',
			'Hold for 20–30 seconds until you feel a stretch in your bicep and forearm.',
			'Switch arms and repeat.'
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Ellbogenbeuger-Dehnung',
			instructions: [
				'Strecke einen Arm nach vorn, Handfläche nach oben.',
				'Drücke mit der anderen Hand die Finger des gestreckten Arms sanft nach unten.',
				'Halte 20–30 Sekunden, bis du eine Dehnung in Bizeps und Unterarm spürst.',
				'Arm wechseln und wiederholen.'
			]
		}
	},
];

/** IDs of static exercises classified as stretches (incl. yoga-style flexibility poses) */
const STATIC_STRETCH_IDS = new Set<string>([
	'neck-circle-stretch',
	'side-push-neck-stretch',
	'seated-shoulder-flexor-stretch-bent-knee',
	'shoulder-stretch-behind-back',
	'elbows-back-stretch',
	'back-pec-stretch',
	'cow-stretch',
	'thoracic-bridge',
	'butterfly-yoga-pose',
	'seated-single-leg-hamstring-stretch',
	'kneeling-toe-up-hamstring-stretch',
	'side-lunge-stretch',
	'lying-lower-back-stretch',
	'calf-stretch-wall',
	'elbow-flexor-stretch',
]);

/** IDs of static exercises classified as cardio (continuous, cardiovascular-system target) */
const STATIC_CARDIO_IDS = new Set<string>([
	'running',
	'walking',
	'cycling-indoor',
	'cycling-outdoor',
	'swimming',
	'rowing-machine',
	'rowing-outdoor',
	'hiking',
	'elliptical',
	'stair-climber',
]);

/** IDs of static exercises classified as Olympic weightlifting, matching how ExerciseDB
 *  types its one such entry (dumbbell-clean-and-press) rather than lumping them in with
 *  general strength work. */
const STATIC_WEIGHTLIFTING_IDS = new Set<string>([
	'clean-and-press-barbell',
]);

/** IDs of static exercises classified as strength — resistance work done for reps. */
const STATIC_STRENGTH_IDS = new Set<string>([
	'mountain-climber',
	'glute-bridge',
	'kettlebell-swing',
	'chest-press-machine',
	'chest-fly-machine',
	'hip-abduction-machine',
	// chest
	'incline-bench-press-barbell',
	'decline-bench-press-barbell',
	'bench-press-dumbbell',
	'incline-bench-press-dumbbell',
	'chest-fly-dumbbell',
	'cable-crossover',
	// back
	'bent-over-row-barbell',
	'deadlift-barbell',
	'lat-pulldown-cable',
	'seated-row-cable',
	't-bar-row',
	'incline-row-dumbbell',
	'face-pull-cable',
	// shoulders
	'overhead-press-barbell',
	'lateral-raise-cable',
	'upright-row-barbell',
	'shrug-barbell',
	'shrug-dumbbell',
	// arms
	'bench-press-close-grip-barbell',
	'bicep-curl-barbell',
	'bicep-curl-dumbbell',
	'hammer-curl-dumbbell',
	'preacher-curl-barbell',
	'concentration-curl-dumbbell',
	'cable-curl',
	'tricep-pushdown-cable',
	'skullcrusher-barbell',
	'overhead-tricep-extension-dumbbell',
	'kickback-dumbbell',
	// legs
	'squat-barbell',
	'front-squat-barbell',
	'leg-press-machine',
	'leg-extension-machine',
	'leg-curl-machine',
	'romanian-deadlift-barbell',
	'calf-raise-machine',
	'nordic-hamstring-curl',
	'hack-squat-machine',
	// core
	'decline-crunch',
	'flat-leg-raise',
	'hanging-leg-raise',
	'cable-crunch',
	'ab-wheel-rollout',
	'farmers-walk',
]);

// Apply exerciseType classification post-hoc so we don't need to touch each entry.
//
// Every static-only exercise is listed in exactly one set above. There is deliberately
// no catch-all default: an unclassified exercise stays undefined, which shows up as a
// missing type chip, rather than being silently mislabelled as strength. Only the
// EDB-mapped entries get their type from ExerciseDB (see exercisedb.ts), and for those
// our classification wins — EDB often tags hand-curated stretches as STRENGTH.
for (const ex of exercises) {
	if (ex.exerciseType) continue;
	if (STATIC_STRETCH_IDS.has(ex.id)) {
		ex.exerciseType = ex.id === 'butterfly-yoga-pose' ? 'YOGA' : 'STRETCHING';
	} else if (STATIC_CARDIO_IDS.has(ex.id)) {
		ex.exerciseType = 'CARDIO';
	} else if (STATIC_WEIGHTLIFTING_IDS.has(ex.id)) {
		ex.exerciseType = 'WEIGHTLIFTING';
	} else if (STATIC_STRENGTH_IDS.has(ex.id)) {
		ex.exerciseType = 'STRENGTH';
	}
}

// Lookup map for O(1) access by ID
export const exerciseMap = new Map<string, Exercise>(exercises.map((e) => [e.id, e]));

export function getExerciseById(id: string, lang?: 'en' | 'de'): LocalizedExercise | undefined {
	const e = exerciseMap.get(canonicalExerciseId(id));
	if (!e) return undefined;
	return localizeExercise(e, lang ?? 'en');
}

export function getFilterOptions(): {
	bodyParts: string[];
	equipment: string[];
	targets: string[];
} {
	const bodyParts = new Set<string>();
	const equipment = new Set<string>();
	const targets = new Set<string>();

	for (const e of exercises) {
		bodyParts.add(e.bodyPart);
		equipment.add(e.equipment);
		targets.add(e.target);
	}

	return {
		bodyParts: [...bodyParts].sort(),
		equipment: [...equipment].sort(),
		targets: [...targets].sort()
	};
}

import { fuzzyScore } from '#lib/js/fuzzy.ts';

export function searchExercises(opts: {
	search?: string;
	bodyPart?: string;
	equipment?: string;
	target?: string;
	lang?: 'en' | 'de';
}): LocalizedExercise[] {
	const lang = opts.lang ?? 'en';
	let results: LocalizedExercise[] = exercises.map(e => localizeExercise(e, lang));

	if (opts.bodyPart) {
		results = results.filter((e) => e.bodyPart === opts.bodyPart);
	}
	if (opts.equipment) {
		results = results.filter((e) => e.equipment === opts.equipment);
	}
	if (opts.target) {
		results = results.filter((e) => e.target === opts.target);
	}
	if (opts.search) {
		const query = opts.search.toLowerCase();
		const scored: { exercise: LocalizedExercise; score: number }[] = [];
		for (const e of results) {
			const text = `${e.localName} ${e.name} ${e.localTarget} ${e.localBodyPart} ${e.localEquipment} ${e.localSecondaryMuscles.join(' ')}`.toLowerCase();
			const score = fuzzyScore(query, text);
			if (score > 0) scored.push({ exercise: e, score });
		}
		scored.sort((a, b) => b.score - a.score);
		results = scored.map((s) => s.exercise);
	}

	return results;
}
