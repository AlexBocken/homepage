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
			'Lie on the bench with your feet flat on the floor. Grip the bar slightly wider than your shoulders.',
			'Pull your shoulder blades back and down, then lift the bar out of the rack and hold it over your shoulders.',
			'Lower the bar with control to the middle of your chest, your elbows pointing diagonally down rather than straight out to the sides.',
			'Press the bar back up until your arms are straight.',
		]
	,
		de: {
			name: 'Bankdrücken (Langhantel)',
			instructions: [
				'Lege dich auf die Bank, die Füsse stehen flach auf dem Boden. Greife die Stange etwas breiter als schulterbreit.',
				'Ziehe die Schulterblätter nach hinten unten, hebe die Stange aus der Ablage und halte sie über den Schultern.',
				'Senke die Stange kontrolliert zur Brustmitte, die Ellbogen zeigen schräg nach unten statt gerade zur Seite.',
				'Drücke die Stange wieder hoch, bis die Arme gestreckt sind.',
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
				'Stelle die Bank auf 30–45 Grad Neigung.',
				'Lehne dich zurück und greife die Langhantel etwas breiter als schulterbreit.',
				'Senke die Stange zur oberen Brust.',
				'Drücke sie hoch, bis die Arme gestreckt sind.',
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
				'Stelle die Bank auf eine negative Neigung und sichere die Beine.',
				'Greife die Langhantel etwas breiter als schulterbreit.',
				'Senke die Stange zur unteren Brust.',
				'Drücke sie hoch, bis die Arme gestreckt sind.',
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
				'Lege dich flach auf die Bank und greife die Langhantel schulterbreit oder etwas enger.',
				'Senke die Stange zur unteren Brust, die Ellbogen bleiben nah am Körper.',
				'Drücke sie hoch, bis die Arme gestreckt sind.',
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
				'Lege dich flach auf die Bank und halte je eine Kurzhantel auf Brusthöhe.',
				'Drücke die Kurzhanteln hoch, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert zurück auf Brusthöhe.',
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
				'Stelle die Bank auf 30–45 Grad Neigung.',
				'Halte je eine Kurzhantel auf Brusthöhe.',
				'Drücke die Kurzhanteln hoch, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert ab.',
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
			'Lie flat on the bench and hold the dumbbells above your chest, palms facing each other, elbows slightly bent.',
			'Lower the dumbbells out to the sides in a wide arc to about chest height. The bend in your elbows stays the same.',
			'Bring the dumbbells back together above your chest in the same arc.',
		]
	,
		de: {
			name: 'Fliegende (Kurzhantel)',
			instructions: [
				'Lege dich flach auf die Bank und halte die Kurzhanteln über der Brust, Handflächen zueinander, Ellbogen leicht gebeugt.',
				'Senke die Kurzhanteln in einem weiten Bogen zur Seite bis etwa auf Brusthöhe. Der Winkel in den Ellbogen bleibt gleich.',
				'Führe die Kurzhanteln im selben Bogen wieder über der Brust zusammen.',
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
				'Greife die Parallelbarren und drücke dich hoch.',
				'Lehne dich leicht nach vorn und senke den Körper, indem du die Ellbogen beugst.',
				'Gehe so tief, bis du eine Dehnung in der Brust spürst.',
				'Drücke dich zurück in die Ausgangsposition.',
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
				'Beginne im hohen Stütz, die Hände etwas breiter als schulterbreit, der Körper von Kopf bis Fersen in einer Linie.',
				'Senke den Körper, bis die Brust fast den Boden berührt.',
				'Drücke dich zurück in die Ausgangsposition.',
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
				'Stelle beide Kabelzüge auf die höchste Position und greife die Griffe.',
				'Mache einen Schritt nach vorn und führe die Griffe in einer Umarmungsbewegung vor der Brust zusammen.',
				'Kehre langsam in die Ausgangsposition zurück.',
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
			'Stand with your feet shoulder-width apart and grip the barbell overhand, slightly wider than your shoulders.',
			'Bend forward at the hips with your knees slightly bent and your back flat. The bar hangs from straight arms.',
			'Pull the bar to your upper abdomen, elbows close to your body.',
			'Lower the bar with control. Your torso stays still.',
		]
	,
		de: {
			name: 'Vorgebeugtes Rudern (Langhantel)',
			instructions: [
				'Stelle die Füsse schulterbreit auf und greife die Langhantel im Obergriff etwas breiter als schulterbreit.',
				'Beuge dich mit leicht gebeugten Knien und flachem Rücken aus der Hüfte nach vorn. Die Stange hängt an gestreckten Armen.',
				'Ziehe die Stange zum oberen Bauch, die Ellbogen nah am Körper.',
				'Senke die Stange kontrolliert ab. Der Oberkörper bleibt still.',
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
				'Stelle dich hüftbreit hin, die Langhantel über der Fussmitte.',
				'Beuge Hüfte und Knie und greife die Stange knapp ausserhalb der Knie.',
				'Halte den Rücken gerade und die Brust raus, drücke durch die Fersen und richte dich auf.',
				'Senke die Stange kontrolliert zurück zum Boden.',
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
				'Hänge dich im Obergriff an eine Klimmzugstange, die Hände etwas breiter als schulterbreit.',
				'Ziehe die Schulterblätter nach hinten unten und spanne den Rumpf an. Bei tiefer Stange beuge die Knie und kreuze die Knöchel.',
				'Ziehe dich ohne Schwung hoch, bis das Kinn über der Stange ist.',
				'Halte kurz inne und senke dich dann kontrolliert ab, bis die Arme ganz gestreckt sind.',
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
				'Hänge dich im Untergriff an eine Klimmzugstange, die Hände schulterbreit.',
				'Ziehe dich hoch, bis das Kinn über der Stange ist.',
				'Senke dich kontrolliert wieder ab.',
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
			'Sit at the machine and set the pad tight against your thighs. Grip the bar overhand, wider than your shoulders.',
			'Pull the bar down to your upper chest, leading with your elbows and without swinging back.',
			'Let the bar rise slowly until your arms are straight.',
		]
	,
		de: {
			name: 'Latzug (Kabelzug)',
			instructions: [
				'Setze dich an die Maschine und stelle das Polster fest an die Oberschenkel. Greife die Stange im Obergriff breiter als schulterbreit.',
				'Ziehe die Stange zur oberen Brust, die Ellbogen führen, ohne Schwung nach hinten.',
				'Lass die Stange langsam hoch, bis die Arme gestreckt sind.',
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
			'Sit with your feet on the platform, knees slightly bent and back upright. Grip the handle with straight arms.',
			'Pull the handle to your abdomen and squeeze your shoulder blades together.',
			'Let the handle return slowly until your arms are straight. Your back stays upright.',
		]
	,
		de: {
			name: 'Rudern sitzend (Kabelzug)',
			instructions: [
				'Setze dich hin, die Füsse auf der Plattform, Knie leicht gebeugt, Rücken aufrecht. Greife den Griff mit gestreckten Armen.',
				'Ziehe den Griff zum Bauch und drücke die Schulterblätter zusammen.',
				'Lass den Griff langsam zurück, bis die Arme gestreckt sind. Der Rücken bleibt aufrecht.',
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
				'Stütze ein Knie und die Hand derselben Seite auf eine Bank, der Rücken ist flach und parallel zum Boden. Halte in der anderen Hand eine Kurzhantel, der Arm hängt nach unten.',
				'Ziehe die Kurzhantel zur Hüfte, der Ellbogen bleibt nah am Körper und der Rumpf still.',
				'Senke die Kurzhantel kontrolliert ab.',
				'Mache alle Wiederholungen und wechsle dann die Seite.',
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
			'Stand over the bar of the T-bar row or landmine and grip the handle.',
			'Bend forward at the hips with a flat back and slightly bent knees, arms straight.',
			'Pull the handle to your abdomen and squeeze your shoulder blades together.',
			'Lower with control. Your torso stays still.',
		]
	,
		de: {
			name: 'T-Bar-Rudern',
			instructions: [
				'Stelle dich über die Stange der T-Bar- oder Landmine-Station und fasse den Griff.',
				'Beuge dich mit flachem Rücken und leicht gebeugten Knien aus der Hüfte nach vorn, die Arme sind gestreckt.',
				'Ziehe den Griff zum Bauch und drücke die Schulterblätter zusammen.',
				'Senke das Gewicht kontrolliert ab. Der Oberkörper bleibt still.',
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
				'Lege dich bäuchlings auf eine 30–45 Grad geneigte Schrägbank.',
				'Halte in jeder Hand eine Kurzhantel, die Arme hängen nach unten.',
				'Ziehe die Kurzhanteln zu den Seiten und drücke die Schulterblätter zusammen.',
				'Senke sie kontrolliert ab.',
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
			'Attach a rope to the cable at face height. Grip both ends and step back until your arms are straight.',
			'Pull the rope towards your face with your elbows high and wide, and move the ends apart.',
			'Finish with your hands beside your ears, knuckles pointing up.',
			'Return slowly until your arms are straight.',
		]
	,
		de: {
			name: 'Face Pull (Kabelzug)',
			instructions: [
				'Befestige ein Seil auf Gesichtshöhe am Kabelzug. Greife beide Enden und gehe zurück, bis die Arme gestreckt sind.',
				'Ziehe das Seil zum Gesicht, die Ellbogen hoch und weit aussen, und führe die Enden auseinander.',
				'Am Ende sind die Hände neben den Ohren, die Knöchel zeigen nach oben.',
				'Kehre langsam zurück, bis die Arme gestreckt sind.',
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
				'Stelle dich schulterbreit hin, die Langhantel auf Schulterhöhe.',
				'Drücke die Stange über den Kopf, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert auf Schulterhöhe ab.',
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
				'Sitze oder stehe aufrecht und halte die Kurzhanteln auf Schulterhöhe.',
				'Drücke die Kurzhanteln über den Kopf, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert auf Schulterhöhe ab.',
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
				'Stehe aufrecht mit je einer Kurzhantel an den Seiten.',
				'Hebe die Kurzhanteln seitlich an, bis die Arme parallel zum Boden sind.',
				'Senke sie kontrolliert ab.',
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
				'Stelle dich seitlich zu einem tiefen Kabelzug und greife den Griff mit der entfernten Hand.',
				'Hebe den Arm zur Seite, bis er parallel zum Boden ist.',
				'Senke ihn kontrolliert ab.',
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
				'Stehe aufrecht und halte die Kurzhanteln vor den Oberschenkeln.',
				'Hebe eine oder beide Kurzhanteln nach vorn, bis die Arme parallel zum Boden sind.',
				'Senke sie kontrolliert ab.',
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
			'Hold a dumbbell in each hand and bend forward at the hips with a flat back. Let your arms hang down.',
			'With your elbows slightly bent, raise the dumbbells out to the sides to shoulder height.',
			'Lower with control.',
		]
	,
		de: {
			name: 'Reverse Fly (Kurzhantel)',
			instructions: [
				'Halte in jeder Hand eine Kurzhantel und beuge dich mit flachem Rücken in der Hüfte nach vorn. Lass die Arme hängen.',
				'Hebe die Kurzhanteln mit leicht gebeugten Ellbogen zur Seite bis auf Schulterhöhe.',
				'Senke sie kontrolliert ab.',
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
			'Stand and hold the barbell in front of your thighs, overhand, hands slightly narrower than your shoulders.',
			'Pull the bar up along your body to your upper chest, elbows leading. Stop when your elbows reach shoulder height.',
			'Lower with control. Pull less high if your shoulders hurt.',
		]
	,
		de: {
			name: 'Aufrechtes Rudern (Langhantel)',
			instructions: [
				'Stehe aufrecht und halte die Langhantel im Obergriff vor den Oberschenkeln, die Hände etwas enger als schulterbreit.',
				'Ziehe die Stange am Körper entlang zur oberen Brust, die Ellbogen führen. Stoppe, wenn die Ellbogen auf Schulterhöhe sind.',
				'Senke sie kontrolliert ab. Ziehe weniger hoch, wenn die Schultern schmerzen.',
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
				'Stehe aufrecht und halte eine Langhantel mit gestreckten Armen.',
				'Ziehe die Schultern gerade nach oben zu den Ohren.',
				'Halte oben kurz und senke sie dann kontrolliert ab.',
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
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten.',
				'Ziehe die Schultern gerade nach oben zu den Ohren.',
				'Halte oben kurz und senke sie dann kontrolliert ab.',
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
			'Stand and hold a barbell with an underhand grip at shoulder width, arms straight.',
			'Curl the bar towards your shoulders. Your elbows stay at your sides.',
			'Lower with control until your arms are straight.',
		]
	,
		de: {
			name: 'Bizepscurl (Langhantel)',
			instructions: [
				'Stehe aufrecht und halte eine Langhantel schulterbreit im Untergriff, die Arme gestreckt.',
				'Beuge die Ellbogen und hebe die Stange zu den Schultern. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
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
			'Stand and hold a dumbbell in each hand at your sides, palms forward.',
			'Curl the dumbbells towards your shoulders. Your elbows stay at your sides.',
			'Lower with control until your arms are straight.',
		]
	,
		de: {
			name: 'Bizepscurl (Kurzhantel)',
			instructions: [
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten, die Handflächen nach vorn.',
				'Beuge die Ellbogen und hebe die Kurzhanteln zu den Schultern. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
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
			'Stand and hold a dumbbell in each hand at your sides, palms facing each other.',
			'Curl the dumbbells towards your shoulders without turning your hands. Your elbows stay at your sides.',
			'Lower with control until your arms are straight.',
		]
	,
		de: {
			name: 'Hammercurl (Kurzhantel)',
			instructions: [
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten, die Handflächen zueinander.',
				'Beuge die Ellbogen und hebe die Kurzhanteln zu den Schultern, ohne die Hände zu drehen. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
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
				'Setze dich an eine Scottbank, die Oberarme liegen auf dem Polster.',
				'Greife die Langhantel im Untergriff.',
				'Hebe die Stange, indem du die Ellbogen beugst, und senke sie dann kontrolliert ab.',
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
			'Sit on a bench with your legs apart, a dumbbell in one hand. Rest your elbow against the inside of your thigh, arm straight.',
			'Curl the dumbbell towards your shoulder. Your upper arm stays still.',
			'Lower with control. Finish your reps, then switch arms.',
		]
	,
		de: {
			name: 'Konzentrationscurl (Kurzhantel)',
			instructions: [
				'Setze dich mit gespreizten Beinen auf eine Bank, eine Kurzhantel in der Hand. Stütze den Ellbogen an die Innenseite des Oberschenkels, der Arm ist gestreckt.',
				'Beuge den Ellbogen und hebe die Kurzhantel zur Schulter. Der Oberarm bleibt still.',
				'Senke sie kontrolliert ab. Mache alle Wiederholungen und wechsle dann den Arm.',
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
			'Stand facing a low cable pulley and grip a straight or EZ bar underhand, arms straight.',
			'Curl the bar towards your shoulders. Your elbows stay at your sides.',
			'Lower with control until your arms are straight.',
		]
	,
		de: {
			name: 'Bizepscurl (Kabelzug)',
			instructions: [
				'Stelle dich vor einen tiefen Kabelzug und greife eine gerade oder SZ-Stange im Untergriff, die Arme gestreckt.',
				'Beuge die Ellbogen und hebe die Stange zu den Schultern. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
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
			'Stand facing a high cable pulley and grip the bar or rope, elbows bent and close to your sides.',
			'Push down until your arms are straight. Your upper arms stay still.',
			'Return slowly to the starting position.',
		]
	,
		de: {
			name: 'Trizepsdrücken (Kabelzug)',
			instructions: [
				'Stelle dich vor einen hohen Kabelzug und greife die Stange oder das Seil, die Ellbogen gebeugt und nah am Körper.',
				'Drücke nach unten, bis die Arme gestreckt sind. Die Oberarme bleiben still.',
				'Kehre langsam in die Ausgangsposition zurück.',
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
			'Lie on a bench and hold the dumbbells over your chest with straight arms, palms facing each other.',
			'Bend your elbows and lower the dumbbells beside your forehead. Your upper arms stay still.',
			'Straighten your arms again.',
		]
	,
		de: {
			name: 'Stirndrücken (Kurzhantel)',
			instructions: [
				'Lege dich auf eine Bank und halte die Kurzhanteln mit gestreckten Armen über der Brust, die Handflächen zueinander.',
				'Beuge die Ellbogen und senke die Kurzhanteln neben die Stirn. Die Oberarme bleiben still.',
				'Strecke die Arme wieder.',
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
				'Lege dich flach auf eine Bank und halte eine Langhantel mit gestreckten Armen über der Brust.',
				'Beuge die Ellbogen und senke die Stange zur Stirn. Die Oberarme bleiben still.',
				'Strecke die Arme wieder.',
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
			'Sit or stand and hold one dumbbell overhead with both hands, arms straight.',
			'Bend your elbows and lower the dumbbell behind your head. Your upper arms stay still beside your head.',
			'Straighten your arms again.',
		]
	,
		de: {
			name: 'Trizepsdrücken über Kopf (Kurzhantel)',
			instructions: [
				'Sitze oder stehe und halte eine Kurzhantel mit beiden Händen über dem Kopf, die Arme gestreckt.',
				'Beuge die Ellbogen und senke die Kurzhantel hinter den Kopf. Die Oberarme bleiben neben dem Kopf und still.',
				'Strecke die Arme wieder.',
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
				'Greife die Parallelbarren und drücke dich hoch, der Oberkörper bleibt aufrecht.',
				'Senke dich, indem du die Ellbogen auf etwa 90 Grad beugst. Sie bleiben nah am Körper.',
				'Drücke dich zurück in die Ausgangsposition.',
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
			'Hold a dumbbell in each hand and bend forward at the hips with a flat back. Keep your upper arms along your torso, elbows bent to 90 degrees.',
			'Straighten your arms backwards. Only your forearms move.',
			'Return with control.',
		]
	,
		de: {
			name: 'Kickback (Kurzhantel)',
			instructions: [
				'Halte in jeder Hand eine Kurzhantel und beuge dich mit flachem Rücken aus der Hüfte nach vorn. Die Oberarme liegen am Oberkörper, die Ellbogen sind 90 Grad gebeugt.',
				'Strecke die Arme nach hinten. Nur die Unterarme bewegen sich.',
				'Kehre kontrolliert zurück.',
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
				'Lege die Langhantel auf den oberen Rücken (High Bar) oder die hinteren Schultern (Low Bar).',
				'Stelle die Füsse schulterbreit auf.',
				'Gehe in die Hocke, bis die Oberschenkel mindestens parallel zum Boden sind.',
				'Drücke dich durch die Fersen wieder hoch.',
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
				'Lege die Langhantel vorn auf die Schultern.',
				'Gehe in die Hocke, die Ellbogen bleiben hoch und der Oberkörper aufrecht.',
				'Drücke dich durch die Fersen wieder hoch.',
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
			'Sit in the machine with your back against the pad, feet shoulder-width apart on the platform.',
			'Lower the platform until your knees are bent to about 90 degrees. Your lower back and seat stay on the pad.',
			'Push the platform back up without locking your knees.',
		]
	,
		de: {
			name: 'Beinpresse (Maschine)',
			instructions: [
				'Setze dich in die Beinpresse, der Rücken liegt am Polster, die Füsse stehen schulterbreit auf der Plattform.',
				'Senke die Plattform, bis die Knie etwa 90 Grad gebeugt sind. Unterer Rücken und Gesäss bleiben auf dem Polster.',
				'Drücke die Plattform zurück, ohne die Knie ganz durchzustrecken.',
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
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten.',
				'Mache mit einem Bein einen Schritt nach hinten und senke dich, bis beide Knie 90 Grad gebeugt sind.',
				'Drücke dich mit dem vorderen Fuss zurück in die Ausgangsposition und wechsle dann das Bein.',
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
			'Stand about one long step in front of a bench, a dumbbell in each hand. Place the top of one foot on the bench behind you.',
			'Lower your body until your front thigh is parallel to the floor.',
			'Push through your front foot to stand back up. Finish your reps, then switch legs.',
		]
	,
		de: {
			name: 'Bulgarische Kniebeuge (Kurzhantel)',
			instructions: [
				'Stelle dich etwa einen grossen Schritt vor eine Bank, in jeder Hand eine Kurzhantel. Lege den Rist eines Fusses hinter dir auf die Bank.',
				'Senke dich, bis der vordere Oberschenkel parallel zum Boden ist.',
				'Drücke dich mit dem vorderen Fuss wieder hoch. Mache alle Wiederholungen und wechsle dann das Bein.',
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
				'Setze dich in die Maschine, das Polster liegt unten an den Schienbeinen.',
				'Strecke die Beine, bis sie gerade sind.',
				'Senke das Gewicht kontrolliert ab.',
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
				'Lege dich bäuchlings auf die Maschine, das Polster liegt hinten an den Knöcheln.',
				'Ziehe die Fersen zum Gesäss.',
				'Senke das Gewicht kontrolliert ab.',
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
			'Stand and hold a barbell with an overhand grip in front of your thighs.',
			'Push your hips back and bend forward with a straight back, knees only slightly bent.',
			'Lower the bar along your legs until you feel a stretch in your hamstrings.',
			'Push your hips forward to stand back up.',
		]
	,
		de: {
			name: 'Rumänisches Kreuzheben (Langhantel)',
			instructions: [
				'Stehe aufrecht und halte eine Langhantel im Obergriff vor den Oberschenkeln.',
				'Schiebe das Gesäss nach hinten und beuge dich mit geradem Rücken nach vorn, die Knie nur leicht gebeugt.',
				'Senke die Stange an den Beinen entlang, bis du eine Dehnung in den hinteren Oberschenkeln spürst.',
				'Schiebe die Hüfte nach vorn und richte dich wieder auf.',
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
				'Stehe aufrecht und halte die Kurzhanteln vor den Oberschenkeln.',
				'Beuge dich aus der Hüfte und schiebe das Gesäss nach hinten, Rücken gerade, Beine fast gestreckt.',
				'Senke die Kurzhanteln an den Beinen entlang, bis du eine Dehnung in den hinteren Oberschenkeln spürst.',
				'Schiebe die Hüfte nach vorn und richte dich wieder auf.',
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
				'Beginne in der Liegestützposition, Hände unter den Schultern, der Körper bildet eine gerade Linie.',
				'Ziehe ein Knie zur Brust, ohne die Hüfte anzuheben.',
				'Wechsle die Beine in einem schnellen, gleichmässigen Rhythmus. Der Rumpf ist angespannt, die Schultern bleiben über den Händen.',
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
				'Lege dich auf den Rücken, die Knie gebeugt, die Füsse hüftbreit flach auf dem Boden.',
				'Drücke durch die Fersen und hebe die Hüfte, bis Knie, Hüfte und Schultern eine gerade Linie bilden.',
				'Spanne oben kurz das Gesäss an, ohne ins Hohlkreuz zu gehen.',
				'Senke die Hüfte kontrolliert ab.',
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
				'Stelle dich etwas breiter als schulterbreit hin, die Kettlebell einen kleinen Schritt vor dir.',
				'Beuge dich mit geradem Rücken aus der Hüfte, greife die Kettlebell mit beiden Händen und schwinge sie zwischen den Beinen nach hinten.',
				'Strecke die Hüfte explosiv. Die Kettlebell steigt bis auf Brusthöhe, die Arme führen sie nur.',
				'Lass sie zwischen den Beinen zurückschwingen und gehe direkt in die nächste Wiederholung.',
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
				'Stelle den Sitz so ein, dass die Griffe auf Höhe der Brustmitte sind. Lehne den Rücken ans Polster.',
				'Drücke die Griffe nach vorn, bis die Arme fast gestreckt sind.',
				'Führe sie langsam zurück, bis du eine leichte Dehnung in der Brust spürst, ohne das Gewicht abzusetzen.',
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
				'Lehne den Rücken ans Polster, die Griffe sind auf Brusthöhe, die Ellbogen leicht gebeugt.',
				'Führe die Griffe in einem weiten Bogen vor der Brust zusammen.',
				'Spanne die Brust kurz an und öffne die Arme dann langsam, bis sie auf Höhe des Körpers sind.',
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
				'Lehne den Rücken ans Polster, die Beinpolster liegen aussen an den Knien.',
				'Drücke die Knie so weit wie angenehm nach aussen.',
				'Halte kurz und führe die Knie dann langsam zusammen, ohne das Gewicht fallen zu lassen.',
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
			'Sit on the floor with your upper back against a bench and the barbell over your hips. Place your feet flat, about shoulder-width apart, and hold the bar.',
			'Push through your heels and lift your hips until your torso and thighs are level. Your knees are bent to about 90 degrees.',
			'Squeeze your glutes at the top without arching your lower back.',
			'Lower with control.',
		]
	,
		de: {
			name: 'Hip Thrust (Langhantel)',
			instructions: [
				'Setze dich auf den Boden, der obere Rücken lehnt an einer Bank, die Langhantel liegt über der Hüfte. Stelle die Füsse etwa schulterbreit flach auf und halte die Stange fest.',
				'Drücke durch die Fersen und hebe die Hüfte, bis Oberkörper und Oberschenkel auf einer Höhe sind. Die Knie sind etwa 90 Grad gebeugt.',
				'Spanne oben das Gesäss an, ohne ins Hohlkreuz zu gehen.',
				'Senke die Hüfte kontrolliert ab.',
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
			'Stand with your shoulders under the pads and the balls of your feet on the edge of the platform, knees straight.',
			'Lower your heels as far as is comfortable.',
			'Push up onto your toes as high as possible.',
			'Lower with control.',
		]
	,
		de: {
			name: 'Wadenheben (Maschine)',
			instructions: [
				'Stelle dich mit den Schultern unter die Polster und mit den Fussballen auf die Kante der Plattform, die Knie gestreckt.',
				'Senke die Fersen so weit ab, wie es angenehm ist.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen.',
				'Senke dich kontrolliert ab.',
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
				'Stelle dich mit den Fussballen auf die Kante einer Stufe. Halte in einer Hand eine Kurzhantel vor dem Körper und sichere mit der anderen das Gleichgewicht, zum Beispiel an einem Rack oder einer Wand.',
				'Senke die Fersen unter die Stufe ab, bis du eine Dehnung in den Waden spürst.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
				'Senke dich kontrolliert ab. Wechsle die Hand von Satz zu Satz. Es geht auch ohne Gewicht.',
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
				'Knie dich auf ein Polster, die Knöchel sind unter einem festen Gegenstand oder von einem Partner gesichert.',
				'Halte den Körper von den Knien bis zum Kopf gerade.',
				'Senke dich langsam nach vorn, indem sich die Knie strecken, und bremse mit den hinteren Oberschenkeln.',
				'Gehe so weit, wie du es kontrollieren kannst, und drücke dich dann leicht vom Boden ab, um zurückzukommen.',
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
			'Stand with your feet about shoulder-width apart, toes turned out slightly. Hold a dumbbell upright against your chest with both hands.',
			'Squat down as deep as you can while your torso stays upright and your heels stay down.',
			'Push through your whole foot to stand back up.',
		]
	,
		de: {
			name: 'Goblet Squat (Kurzhantel)',
			instructions: [
				'Stelle die Füsse etwa schulterbreit auf, die Zehen zeigen leicht nach aussen. Halte eine Kurzhantel senkrecht mit beiden Händen vor der Brust.',
				'Gehe so tief in die Hocke, wie der Oberkörper aufrecht und die Fersen am Boden bleiben.',
				'Drücke dich mit dem ganzen Fuss wieder hoch.',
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
			'Place your shoulders under the pads and your back against the backrest, feet shoulder-width apart on the platform. Release the safety catch.',
			'Bend your knees and go down until they are bent to at least 90 degrees. Your back stays on the pad.',
			'Push back up without locking your knees.',
		]
	,
		de: {
			name: 'Hackenschmidt-Kniebeuge (Maschine)',
			instructions: [
				'Stelle dich mit den Schultern unter die Polster und dem Rücken an die Lehne, die Füsse schulterbreit auf der Plattform. Löse die Sicherung.',
				'Beuge die Knie auf mindestens 90 Grad. Der Rücken bleibt am Polster.',
				'Drücke dich wieder hoch, ohne die Knie ganz durchzustrecken.',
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
				'Stütze dich auf Unterarme und Zehen, die Ellbogen sind unter den Schultern.',
				'Halte den Körper von Kopf bis Fersen in einer geraden Linie, ohne dass die Hüfte absinkt.',
				'Halte die Position für die gewünschte Dauer.',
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
				'Lege dich auf eine Negativbank, die Füsse sind unter den Polstern gesichert.',
				'Lege die Hände hinter den Kopf oder vor die Brust.',
				'Rolle den Oberkörper Richtung Knie auf.',
				'Senke ihn kontrolliert ab.',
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
			'Lie on your back on a bench or the floor, legs straight. Place your hands at your sides or under your hips.',
			'Raise your legs until they point straight up.',
			'Lower them slowly without touching the floor, only as far as your lower back stays down.',
		]
	,
		de: {
			name: 'Beinheben liegend',
			instructions: [
				'Lege dich auf einer Bank oder dem Boden auf den Rücken, die Beine gestreckt. Lege die Hände neben oder unter die Hüfte.',
				'Hebe die Beine, bis sie senkrecht nach oben zeigen.',
				'Senke sie langsam, ohne den Boden zu berühren und nur so weit, wie der untere Rücken unten bleibt.',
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
				'Lege dich auf den Rücken, Knie gebeugt, Füsse flach auf dem Boden.',
				'Lege die Hände hinter den Kopf oder vor die Brust.',
				'Rolle den Oberkörper Richtung Knie auf.',
				'Senke ihn kontrolliert wieder ab.',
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
				'Hänge dich mit gestreckten Armen an eine Klimmzugstange.',
				'Hebe die Beine gestreckt und zusammen, bis sie parallel zum Boden sind oder höher.',
				'Halte kurz und senke sie dann kontrolliert und ohne Schwung ab.',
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
			'Kneel facing a high cable pulley and hold the ends of the rope on either side of your head.',
			'Round your back and bring your elbows towards your knees. Your hips stay still.',
			'Return with control.',
		]
	,
		de: {
			name: 'Crunch (Kabelzug)',
			instructions: [
				'Knie dich vor einen hohen Kabelzug und halte die Seilenden links und rechts neben dem Kopf.',
				'Runde den Rücken und führe die Ellbogen Richtung Knie. Die Hüfte bleibt still.',
				'Kehre kontrolliert zurück.',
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
			'Sit on the floor with your knees bent. Lean back slightly with a straight back; lift your feet to make it harder.',
			'Turn your upper body to one side, then to the other. Your hips stay still.',
			'For more resistance, hold a weight in front of your chest.',
		]
	,
		de: {
			name: 'Russian Twist',
			instructions: [
				'Setze dich mit gebeugten Knien auf den Boden. Lehne dich mit geradem Rücken leicht zurück. Mit angehobenen Füssen wird es schwerer.',
				'Drehe den Oberkörper zur einen Seite, dann zur anderen. Die Hüfte bleibt still.',
				'Für mehr Widerstand halte ein Gewicht vor der Brust.',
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
			'Kneel on a soft mat and hold the ab wheel on the floor in front of you, arms straight.',
			'Brace your abs and roll forward only as far as your lower back doesn\'t sag.',
			'Pull yourself back to the start with your abs.',
		]
	,
		de: {
			name: 'Ab-Wheel-Rollout',
			instructions: [
				'Knie dich auf eine weiche Matte und halte den Bauchroller mit gestreckten Armen vor dir auf dem Boden.',
				'Spanne den Bauch an und rolle nur so weit nach vorn, wie der untere Rücken nicht durchhängt.',
				'Ziehe dich mit den Bauchmuskeln zurück in die Ausgangsposition.',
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
		instructions: [
			'Run upright with your eyes ahead and your shoulders relaxed.',
			'Take short, light steps; your feet land under your body, not far in front of it.',
			'Choose a pace at which you could still talk, and keep it for the time or distance you want.',
		]
	,
		de: {
			name: 'Laufen',
			instructions: [
				'Laufe aufrecht, den Blick nach vorn, die Schultern locker.',
				'Mache kurze, leichte Schritte. Die Füsse setzen unter dem Körper auf, nicht weit davor.',
				'Wähle ein Tempo, bei dem du noch reden könntest, und halte es für die gewünschte Dauer oder Distanz.',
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
				'Gehe in zügigem Tempo für die gewünschte Dauer oder Distanz.',
			]
		}},
	{
		id: 'cycling-indoor',
		name: 'Cycling (Indoor)',
		bodyPart: 'cardio',
		equipment: 'machine',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'glutes', 'hamstrings', 'calves'],
		instructions: [
			'Set the saddle so that your knee is still slightly bent when the pedal is at its lowest point.',
			'Sit down, place your feet on the pedals and hold the handlebars loosely. Start with low resistance.',
			'Pedal at a steady pace for the time or distance you want, back straight.',
			'Slow down gradually at the end to cool down.',
		]
	,
		de: {
			name: 'Radfahren (Indoor)',
			instructions: [
				'Stelle den Sattel so ein, dass das Knie am tiefsten Punkt des Pedals noch leicht gebeugt ist.',
				'Setze dich hin, stelle die Füsse auf die Pedale und halte den Lenker locker. Beginne mit wenig Widerstand.',
				'Tritt in gleichmässigem Tempo für die gewünschte Dauer oder Distanz, der Rücken bleibt gerade.',
				'Werde am Ende allmählich langsamer.',
			]
		}},
	{
		id: 'cycling-outdoor',
		name: 'Cycling (Outdoor)',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'calves', 'glutes'],
		instructions: [
			'Set the saddle so that your knee is still slightly bent when the pedal is at its lowest point.',
			'Choose a gear that lets you pedal smoothly and quickly without pushing hard.',
			'Ride at a steady pace for the time or distance you want. Wear a helmet.',
		]
	,
		de: {
			name: 'Radfahren (draussen)',
			instructions: [
				'Stelle den Sattel so ein, dass das Knie am tiefsten Punkt des Pedals noch leicht gebeugt ist.',
				'Wähle einen Gang, in dem du flüssig und zügig treten kannst, ohne stark zu drücken.',
				'Fahre in gleichmässigem Tempo für die gewünschte Dauer oder Distanz. Trage einen Helm.',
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
				'Schwimme Bahnen in gleichmässigem Tempo in einem Schwimmstil deiner Wahl.',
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
			'Strap your feet in and grip the handle. Start with bent knees, straight arms and your upper body leaning slightly forward.',
			'Push with your legs first, then lean your upper body back slightly, then pull the handle to just below your ribs.',
			'Go back in reverse order: straighten your arms, lean forward, and bend your knees once your hands have passed them.',
		]
	,
		de: {
			name: 'Rudergerät',
			instructions: [
				'Schnalle die Füsse fest und nimm den Griff. Beginne mit gebeugten Knien, gestreckten Armen und leicht vorgelehntem Oberkörper.',
				'Drücke zuerst mit den Beinen, lehne dann den Oberkörper leicht zurück und ziehe zuletzt den Griff bis knapp unter die Rippen.',
				'Zurück geht es umgekehrt: Arme strecken, Oberkörper vorbeugen und die Knie erst beugen, wenn die Hände an ihnen vorbei sind.',
			]
		}},
	{
		id: 'rowing-outdoor',
		name: 'Rowing (Outdoor)',
		bodyPart: 'cardio',
		equipment: 'body weight',
		target: 'cardiovascular system',
		secondaryMuscles: ['lats', 'biceps', 'quadriceps', 'core', 'shoulders'],
		instructions: [
			'Place the blades in the water with bent knees and straight arms.',
			'Push with your legs, then lean back slightly, then pull the oars to your body.',
			'Lift the blades out, straighten your arms, lean forward and slide back calmly.',
			'Keep a steady rhythm for the time or distance you want.',
		]
	,
		de: {
			name: 'Rudern (auf dem Wasser)',
			instructions: [
				'Setze die Ruderblätter mit gebeugten Knien und gestreckten Armen ins Wasser.',
				'Drücke mit den Beinen, lehne dich leicht zurück und ziehe dann die Ruder zum Körper.',
				'Hebe die Blätter aus dem Wasser, strecke die Arme, beuge dich vor und rolle ruhig nach vorn.',
				'Halte einen gleichmässigen Rhythmus für die gewünschte Dauer oder Distanz.',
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
				'Wandere in gleichmässigem Tempo auf Wegen oder in unebenem Gelände.',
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
				'Steige auf die Pedale und halte die Griffe. Stelle Widerstand und Steigung ein, beginne niedrig.',
				'Bewege die Pedale gleichmässig und gleitend in konstantem Tempo.',
				'Schiebe und ziehe die beweglichen Griffe, um die Arme mitzutrainieren. Der Rücken bleibt gerade, der Rumpf angespannt.',
				'Werde am Ende allmählich langsamer.',
			]
		}},
	{
		id: 'stair-climber',
		name: 'Stair Climber',
		bodyPart: 'cardio',
		equipment: 'machine',
		target: 'cardiovascular system',
		secondaryMuscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'],
		instructions: [
			'Step on, start slowly and place your whole foot on each step.',
			'Stay upright. Rest your hands only lightly on the rails, don\'t lean on them.',
			'Climb at a steady pace for the time you want, then slow down gradually.',
		]
	,
		de: {
			name: 'Treppensteiger',
			instructions: [
				'Steige auf, beginne langsam und setze den ganzen Fuss auf jede Stufe.',
				'Bleib aufrecht. Lege die Hände nur leicht auf die Handläufe, ohne dich abzustützen.',
				'Steige in gleichmässigem Tempo für die gewünschte Dauer und werde am Ende allmählich langsamer.',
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
		instructions: [
			'Hold the handles at hip height, elbows close to your body, the rope behind you.',
			'Turn the rope from your wrists, not from your arms.',
			'Jump just high enough for the rope to pass. Land softly on the balls of your feet with your knees slightly bent.',
			'Keep a steady rhythm for the time you want.',
		]
	,
		de: {
			name: 'Seilspringen',
			instructions: [
				'Halte die Griffe auf Hüfthöhe, die Ellbogen nah am Körper, das Seil liegt hinter dir.',
				'Schwinge das Seil aus den Handgelenken, nicht aus den Armen.',
				'Springe nur so hoch, dass das Seil durchpasst. Lande weich auf den Fussballen, die Knie leicht gebeugt.',
				'Halte einen gleichmässigen Rhythmus für die gewünschte Dauer.',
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
			'Stand with the bar over the middle of your feet. Bend your hips and knees and grip it just outside your legs, back flat.',
			'Lift the bar close to your body. Once it passes your knees, straighten your hips explosively and shrug.',
			'Bring your elbows quickly under the bar and catch it on the front of your shoulders with slightly bent knees.',
			'Press the bar overhead until your arms are straight.',
			'Lower it to your shoulders, then to the floor with a flat back.',
		]
	,
		de: {
			name: 'Umsetzen und Drücken (Langhantel)',
			instructions: [
				'Stelle dich so hin, dass die Stange über der Fussmitte ist. Beuge Hüfte und Knie und greife sie knapp ausserhalb der Beine, der Rücken ist flach.',
				'Hebe die Stange nah am Körper. Sobald sie an den Knien vorbei ist, strecke die Hüfte explosiv und ziehe die Schultern hoch.',
				'Bringe die Ellbogen schnell unter die Stange und fange sie mit leicht gebeugten Knien vorn auf den Schultern.',
				'Drücke die Stange über den Kopf, bis die Arme gestreckt sind.',
				'Senke sie zu den Schultern und dann mit flachem Rücken zum Boden.',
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
				'Halte schwere Kurzhanteln oder Farmer\'s-Walk-Griffe an den Seiten.',
				'Gehe mit kontrollierten Schritten für die gewünschte Distanz oder Dauer.',
				'Halte den Rumpf angespannt und die Schultern hinten.',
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
			'Sit or stand upright with your shoulders relaxed.',
			'Lower your chin to your chest and roll your head slowly until your right ear is over your right shoulder. Hold for 5 seconds.',
			'Roll back over your chest to the left side and hold again.',
			'If it feels comfortable, go on into slow full circles, 3 in each direction. Stop if you feel dizzy or it hurts, and stay with half circles if you have neck problems.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Nackenkreisen',
			instructions: [
				'Sitze oder stehe aufrecht, die Schultern sind locker.',
				'Senke das Kinn zur Brust und rolle den Kopf langsam, bis das rechte Ohr über der rechten Schulter ist. Halte 5 Sekunden.',
				'Rolle über die Brust zur linken Seite und halte wieder.',
				'Wenn es sich gut anfühlt, mache langsame ganze Kreise, 3 in jede Richtung. Höre auf bei Schwindel oder Schmerzen und bleib bei Nackenproblemen bei halben Kreisen.',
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
		target: 'anterior deltoids',
		secondaryMuscles: ['biceps', 'pectorals'],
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
				'Setze dich auf den Boden, die Knie gebeugt, die Füsse flach.',
				'Stütze die Hände hinter dir auf, die Finger zeigen vom Körper weg, die Arme sind gestreckt.',
				'Schiebe die Hüfte langsam nach vorn, bis du eine Dehnung vorn in den Schultern spürst.',
				'Halte 20–30 Sekunden.',
			]
		}
	},
	{
		id: 'shoulder-stretch-behind-back',
		name: 'Shoulder Stretch behind the Back',
		bodyPart: 'shoulders',
		equipment: 'body weight',
		target: 'triceps',
		secondaryMuscles: ['rotator cuff', 'anterior deltoids', 'lats'],
		instructions: [
			'Stand upright. Bring one hand over your shoulder and down your back.',
			'Bring the other hand up your back from below.',
			'Try to hook your fingers together. If they don\'t meet, hold a towel between your hands.',
			'Hold for 20–30 seconds, then switch sides.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Schulterdehnung hinter dem Rücken',
			instructions: [
				'Stehe aufrecht. Führe eine Hand über die Schulter den Rücken hinunter.',
				'Führe die andere Hand von unten den Rücken hinauf.',
				'Versuche, die Finger einzuhaken. Wenn sie sich nicht treffen, halte ein Handtuch dazwischen.',
				'Halte 20–30 Sekunden und wechsle dann die Seite.',
			]
		}
	},
	{
		id: 'elbows-back-stretch',
		name: 'Elbows Back Stretch',
		bodyPart: 'chest',
		equipment: 'body weight',
		target: 'pectorals',
		secondaryMuscles: ['anterior deltoids'],
		instructions: [
			'Stand upright and place your hands on your lower back.',
			'Pull your elbows back and squeeze your shoulder blades together until you feel a stretch in your chest. Don\'t arch your lower back.',
			'Hold for 20–30 seconds.',
			'Release and repeat.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Brustdehnung mit Ellbogen nach hinten',
			instructions: [
				'Stehe aufrecht und lege die Hände auf den unteren Rücken.',
				'Ziehe die Ellbogen nach hinten und die Schulterblätter zusammen, bis du eine Dehnung in der Brust spürst. Geh nicht ins Hohlkreuz.',
				'Halte 20–30 Sekunden.',
				'Löse die Dehnung und wiederhole.',
			]
		}
	},
	{
		id: 'back-pec-stretch',
		name: 'Chest Stretch with Hands behind the Back',
		bodyPart: 'chest',
		equipment: 'body weight',
		target: 'pectorals',
		secondaryMuscles: ['anterior deltoids'],
		instructions: [
			'Stand upright, clasp your hands behind your back and straighten your arms.',
			'Lift your chest and raise your arms slowly until you feel a stretch in your chest and front shoulders. Don\'t arch your lower back.',
			'Hold for 20–30 seconds and breathe calmly.',
			'Lower your arms slowly and repeat.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Brustdehnung mit Händen hinter dem Rücken',
			instructions: [
				'Stehe aufrecht, verschränke die Hände hinter dem Rücken und strecke die Arme.',
				'Hebe die Brust und dann langsam die Arme, bis du eine Dehnung in Brust und vorderen Schultern spürst. Geh nicht ins Hohlkreuz.',
				'Halte 20–30 Sekunden und atme ruhig.',
				'Senke die Arme langsam ab und wiederhole.',
			]
		}
	},
	{
		id: 'cow-stretch',
		name: 'Cat-Cow Stretch',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'erector spinae',
		secondaryMuscles: ['abdominals'],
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
				'Beginne im Vierfüsslerstand, die Handgelenke unter den Schultern, die Knie unter der Hüfte.',
				'Atme ein, senke den Bauch Richtung Boden, lass den Rücken durchhängen und hebe den Kopf.',
				'Atme aus, runde den Rücken zur Decke und ziehe das Kinn zur Brust.',
				'Wechsle für die gewünschte Dauer zwischen beiden Positionen.',
			]
		}
	},
	{
		id: 'thoracic-bridge',
		name: 'Thoracic Bridge',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'erector spinae',
		secondaryMuscles: ['glutes', 'anterior deltoids', 'hip flexors'],
		instructions: [
			'Sit on the floor with your knees bent, feet flat and hands behind you.',
			'Press one hand and both feet into the floor, squeeze your glutes and lift your hips as high as you can.',
			'Turn your chest towards the supporting arm and reach your free arm over your head towards the floor. Look at that hand.',
			'Lower your hips, turn back and repeat on the other side. The movement comes from your upper back, not your lower back.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Thorakale Brücke',
			instructions: [
				'Setze dich auf den Boden, die Knie gebeugt, die Füsse flach, die Hände hinter dem Körper.',
				'Drücke eine Hand und beide Füsse in den Boden, spanne das Gesäss an und hebe die Hüfte so hoch wie möglich.',
				'Drehe die Brust zum Stützarm und führe den freien Arm über den Kopf Richtung Boden. Schaue dieser Hand nach.',
				'Senke die Hüfte, drehe dich zurück und wiederhole auf der anderen Seite. Die Bewegung kommt aus dem oberen Rücken, nicht aus dem unteren.',
			]
		}
	},
	{
		id: 'butterfly-yoga-pose',
		name: 'Butterfly Yoga Pose',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'adductors',
		secondaryMuscles: [],
		instructions: [
			'Sit upright on the floor and bring the soles of your feet together. Let your knees fall out to the sides.',
			'Hold your feet and keep your back straight.',
			'Press your thighs down gently with your elbows until you feel a stretch in your inner thighs. Don\'t bounce.',
			'Hold for 30–60 seconds and breathe deeply.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Schmetterlingssitz (Baddha Konasana)',
			instructions: [
				'Setze dich aufrecht auf den Boden und lege die Fusssohlen aneinander. Lass die Knie nach aussen sinken.',
				'Halte die Füsse fest und den Rücken gerade.',
				'Drücke die Oberschenkel sanft mit den Ellbogen nach unten, bis du eine Dehnung an den Innenseiten spürst. Wippe nicht.',
				'Halte 30–60 Sekunden und atme tief.',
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
			'Sit on the floor with one leg straight, toes up. Place the sole of the other foot against your inner thigh.',
			'Bend forward from your hips with a flat back and slide your hands towards your foot until you feel a stretch in the back of your thigh.',
			'Hold for 20–30 seconds without bouncing.',
			'Switch legs and repeat.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Beinbeuger-Dehnung sitzend (einbeinig)',
			instructions: [
				'Setze dich auf den Boden, ein Bein gestreckt, die Zehen nach oben. Lege die Sohle des anderen Fusses an die Innenseite des Oberschenkels.',
				'Beuge dich mit flachem Rücken aus der Hüfte nach vorn und schiebe die Hände Richtung Fuss, bis du eine Dehnung hinten im Oberschenkel spürst.',
				'Halte 20–30 Sekunden, ohne zu wippen.',
				'Wechsle das Bein und wiederhole.',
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
			name: 'Beinbeuger-Dehnung kniend',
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
		secondaryMuscles: ['hamstrings'],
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
				'Stelle die Füsse weit auseinander.',
				'Verlagere das Gewicht auf eine Seite und beuge dieses Knie, das andere Bein bleibt gestreckt und der Fuss flach am Boden.',
				'Halte den Rücken gerade und die Brust oben.',
				'Halte 20–30 Sekunden und wechsle dann die Seite.',
			]
		}
	},
	{
		id: 'lying-lower-back-stretch',
		name: 'Lying Lower Back Stretch',
		bodyPart: 'back',
		equipment: 'body weight',
		target: 'erector spinae',
		secondaryMuscles: ['glutes'],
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
				'Löse langsam und wiederhole.',
			]
		}
	},
	{
		id: 'calf-stretch-wall',
		name: 'Calf Stretch against Wall',
		bodyPart: 'legs',
		equipment: 'body weight',
		target: 'calves',
		secondaryMuscles: [],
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
				'Stelle dich vor eine Wand und lege die Hände auf Schulterhöhe an die Wand.',
				'Stelle einen Fuss nach hinten, das Bein ist gestreckt und die Ferse am Boden.',
				'Lehne dich zur Wand, bis du eine Dehnung in der hinteren Wade spürst.',
				'Halte 20–30 Sekunden und wechsle dann das Bein.',
			]
		}
	},
	{
		id: 'elbow-flexor-stretch',
		name: 'Wrist Flexor Stretch',
		bodyPart: 'arms',
		equipment: 'body weight',
		target: 'forearms',
		secondaryMuscles: [],
		instructions: [
			'Stretch one arm out in front of you, elbow straight, palm facing up.',
			'With your other hand, pull the fingers gently down and towards you until you feel a stretch on the inside of your forearm.',
			'Hold for 20–30 seconds.',
			'Switch arms and repeat.',
		],
		metrics: ['duration'] as MetricField[],
		de: {
			name: 'Dehnung der Handgelenkbeuger',
			instructions: [
				'Strecke einen Arm nach vorn, der Ellbogen ist gestreckt, die Handfläche zeigt nach oben.',
				'Ziehe mit der anderen Hand die Finger sanft nach unten und zu dir, bis du eine Dehnung an der Innenseite des Unterarms spürst.',
				'Halte 20–30 Sekunden.',
				'Wechsle den Arm und wiederhole.',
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
