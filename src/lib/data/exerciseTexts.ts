/**
 * Overview and instructions of every exercise in exercises.ts, in both languages. Server only: two hundred exercises
 * are too much text for the browser, so import it only in `lib/server`. An exercise without a text is a type error.
 *
 * English and German have the same steps. German: informal "du", Swiss spelling.
 */
import type { ExerciseId } from './exercises.ts';

export interface ExerciseText {
	overview: { en: string; de: string };
	instructions: { en: readonly string[]; de: readonly string[] };
}

export const exerciseTexts: Record<ExerciseId, ExerciseText> = {
	'bench-press-barbell': {
		overview: {
			en: 'Fundamental barbell press targeting the chest, triceps, and front deltoids for upper body strength.',
			de: 'Klassische Kraftübung für Brust, Schultern und Trizeps, fördert die Oberkörpermuskulatur.',
		},
		instructions: {
			en: [
				'Lie on the bench with your feet flat on the floor. Grip the bar slightly wider than your shoulders.',
				'Pull your shoulder blades back and down, then lift the bar out of the rack and hold it over your shoulders.',
				'Lower the bar with control to the middle of your chest, your elbows pointing diagonally down rather than straight out to the sides.',
				'Press the bar back up until your arms are straight.',
			],
			de: [
				'Lege dich auf die Bank, die Füsse stehen flach auf dem Boden. Greife die Stange etwas breiter als schulterbreit.',
				'Ziehe die Schulterblätter nach hinten unten, hebe die Stange aus der Ablage und halte sie über den Schultern.',
				'Senke die Stange kontrolliert zur Brustmitte, die Ellbogen zeigen schräg nach unten statt gerade zur Seite.',
				'Drücke die Stange wieder hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'bulgarian-split-squat-dumbbell': {
		overview: {
			en: 'Unilateral squat with rear foot elevated targeting quads, glutes, and hamstrings while correcting imbalances.',
			de: 'Einbeinige Kniebeuge für Quadrizeps, Gesäss und hintere Oberschenkel, verbessert Balance und Mobilität.',
		},
		instructions: {
			en: [
				'Stand about one long step in front of a bench, a dumbbell in each hand. Place the top of one foot on the bench behind you.',
				'Lower your body until your front thigh is parallel to the floor.',
				'Push through your front foot to stand back up. Finish your reps, then switch legs.',
			],
			de: [
				'Stelle dich etwa einen grossen Schritt vor eine Bank, in jeder Hand eine Kurzhantel. Lege den Rist eines Fusses hinter dir auf die Bank.',
				'Senke dich, bis der vordere Oberschenkel parallel zum Boden ist.',
				'Drücke dich mit dem vorderen Fuss wieder hoch. Mache alle Wiederholungen und wechsle dann das Bein.',
			],
		},
	},
	'calf-raise-standing': {
		overview: {
			en: 'Standing calf raise on a step with one dumbbell, for strong calves through the full range.',
			de: 'Wadenheben auf einer Stufe mit einer Kurzhantel, für kräftige Waden über den vollen Bewegungsumfang.',
		},
		instructions: {
			en: [
				'Stand on a step with the balls of your feet on the edge. Hold a dumbbell in front of you in one hand and keep your balance with the other, for example on a rack or a wall.',
				'Lower your heels below the step until you feel a stretch in your calves.',
				'Push up onto your toes as high as possible and hold briefly.',
				'Lower with control. Switch hands from set to set. It also works without a weight.',
			],
			de: [
				'Stelle dich mit den Fussballen auf die Kante einer Stufe. Halte in einer Hand eine Kurzhantel vor dem Körper und sichere mit der anderen das Gleichgewicht, zum Beispiel an einem Rack oder einer Wand.',
				'Senke die Fersen unter die Stufe ab, bis du eine Dehnung in den Waden spürst.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
				'Senke dich kontrolliert ab. Wechsle die Hand von Satz zu Satz. Es geht auch ohne Gewicht.',
			],
		},
	},
	'chest-dip': {
		overview: {
			en: 'Compound upper body exercise targeting the lower chest, triceps, and front shoulders on parallel bars.',
			de: 'Kraftübung für Brustmuskulatur, Trizeps und vordere Schultern.',
		},
		instructions: {
			en: [
				'Grip the parallel bars and lift yourself up.',
				'Lean forward slightly and lower your body by bending the elbows.',
				'Lower until you feel a stretch in the chest.',
				'Push back up to the starting position.',
			],
			de: [
				'Greife die Parallelbarren und drücke dich hoch.',
				'Lehne dich leicht nach vorn und senke den Körper, indem du die Ellbogen beugst.',
				'Gehe so tief, bis du eine Dehnung in der Brust spürst.',
				'Drücke dich zurück in die Ausgangsposition.',
			],
		},
	},
	'chin-up': {
		overview: {
			en: 'Compound bodyweight pull with underhand grip targeting the lats, biceps, and upper back.',
			de: 'Effektive Oberkörperübung für Rücken, Schultern und Arme, verbessert Kraft und Muskeldefinition.',
		},
		instructions: {
			en: [
				'Hang from a pull-up bar with an underhand (supinated) grip, hands shoulder-width apart.',
				'Pull yourself up until your chin is above the bar.',
				'Lower yourself back down with control.',
			],
			de: [
				'Hänge dich im Untergriff an eine Klimmzugstange, die Hände schulterbreit.',
				'Ziehe dich hoch, bis das Kinn über der Stange ist.',
				'Senke dich kontrolliert wieder ab.',
			],
		},
	},
	'crunch': {
		overview: {
			en: 'Core exercise targeting the upper abs through spinal flexion while lying on the floor.',
			de: 'Bauchübung zur Stärkung der Bauchmuskulatur und Verbesserung der Rumpfstabilität.',
		},
		instructions: {
			en: [
				'Lie on your back with knees bent and feet flat on the floor.',
				'Place hands behind your head or across your chest.',
				'Curl your upper body towards your knees.',
				'Lower with control.',
			],
			de: [
				'Lege dich auf den Rücken, Knie gebeugt, Füsse flach auf dem Boden.',
				'Lege die Hände hinter den Kopf oder vor die Brust.',
				'Rolle den Oberkörper Richtung Knie auf.',
				'Senke ihn kontrolliert wieder ab.',
			],
		},
	},
	'dumbbell-row': {
		overview: {
			en: 'One-arm dumbbell row with a bench for support, targeting the lats, middle back and rear shoulders.',
			de: 'Einarmiges Rudern mit Kurzhantel und Bank als Stütze für Rücken, hintere Schultern und Arme.',
		},
		instructions: {
			en: [
				'Place one knee and the hand on the same side on a bench, back flat and parallel to the floor. Hold a dumbbell in the other hand, arm hanging down.',
				'Pull the dumbbell up to your hip, keeping the elbow close to your body and the torso still.',
				'Lower the dumbbell back down with control.',
				'Finish your reps, then switch sides.',
			],
			de: [
				'Stütze ein Knie und die Hand derselben Seite auf eine Bank, der Rücken ist flach und parallel zum Boden. Halte in der anderen Hand eine Kurzhantel, der Arm hängt nach unten.',
				'Ziehe die Kurzhantel zur Hüfte, der Ellbogen bleibt nah am Körper und der Rumpf still.',
				'Senke die Kurzhantel kontrolliert ab.',
				'Mache alle Wiederholungen und wechsle dann die Seite.',
			],
		},
	},
	'front-raise-dumbbell': {
		overview: {
			en: 'Isolation exercise targeting the front deltoids for shoulder strength and definition.',
			de: 'Frontheben mit Kurzhantel für die vorderen Deltamuskeln und Schulterstabilität.',
		},
		instructions: {
			en: [
				'Stand with dumbbells in front of your thighs.',
				'Raise one or both dumbbells to the front until arms are parallel to the floor.',
				'Lower with control.',
			],
			de: [
				'Stehe aufrecht und halte die Kurzhanteln vor den Oberschenkeln.',
				'Hebe eine oder beide Kurzhanteln nach vorn, bis die Arme parallel zum Boden sind.',
				'Senke sie kontrolliert ab.',
			],
		},
	},
	'goblet-squat-dumbbell': {
		overview: {
			en: 'Squat with a dumbbell held against the chest. It trains the quads and glutes, and the weight in front makes it easier to stay upright.',
			de: 'Kniebeuge mit einer Kurzhantel vor der Brust. Sie trainiert Quadrizeps und Gesäss, und das Gewicht vorn hilft dir, aufrecht zu bleiben.',
		},
		instructions: {
			en: [
				'Stand with your feet about shoulder-width apart, toes turned out slightly. Hold a dumbbell upright against your chest with both hands.',
				'Squat down as deep as you can while your torso stays upright and your heels stay down.',
				'Push through your whole foot to stand back up.',
			],
			de: [
				'Stelle die Füsse etwa schulterbreit auf, die Zehen zeigen leicht nach aussen. Halte eine Kurzhantel senkrecht mit beiden Händen vor der Brust.',
				'Gehe so tief in die Hocke, wie der Oberkörper aufrecht und die Fersen am Boden bleiben.',
				'Drücke dich mit dem ganzen Fuss wieder hoch.',
			],
		},
	},
	'hip-thrust-barbell': {
		overview: {
			en: 'Hip extension exercise targeting the glutes and hamstrings for posterior chain strength and power.',
			de: 'Kraftübung für Gesäss und hintere Oberschenkel, verbessert Sprintkraft und Sprungkraft.',
		},
		instructions: {
			en: [
				'Sit on the floor with your upper back against a bench and the barbell over your hips. Place your feet flat, about shoulder-width apart, and hold the bar.',
				'Push through your heels and lift your hips until your torso and thighs are level. Your knees are bent to about 90 degrees.',
				'Squeeze your glutes at the top without arching your lower back.',
				'Lower with control.',
			],
			de: [
				'Setze dich auf den Boden, der obere Rücken lehnt an einer Bank, die Langhantel liegt über der Hüfte. Stelle die Füsse etwa schulterbreit flach auf und halte die Stange fest.',
				'Drücke durch die Fersen und hebe die Hüfte, bis Oberkörper und Oberschenkel auf einer Höhe sind. Die Knie sind etwa 90 Grad gebeugt.',
				'Spanne oben das Gesäss an, ohne ins Hohlkreuz zu gehen.',
				'Senke die Hüfte kontrolliert ab.',
			],
		},
	},
	'hyperextension': {
		overview: {
			en: 'Lower back exercise targeting the erector spinae, glutes, and hamstrings to improve posture and spinal stability.',
			de: 'Kräftigt den unteren Rücken, Gesäss und hintere Oberschenkel, verbessert Haltung und Rückengesundheit.',
		},
		instructions: {
			en: [
				'Set up on a back extension bench with your upper thighs on the pad and your heels secured.',
				'Cross your arms over your chest or place your hands behind your head.',
				'Bend at the hips with a flat back and lower your torso until you feel a mild stretch in your hamstrings.',
				'Raise your torso until your body is in line with your legs, squeezing your glutes. Don\'t go further.',
				'Lower slowly and repeat.',
			],
			de: [
				'Lege die Oberschenkel auf das Polster der Hyperextensionsbank und fixiere die Fersen.',
				'Kreuze die Arme vor der Brust oder lege die Hände hinter den Kopf.',
				'Beuge dich mit flachem Rücken in der Hüfte und senke den Oberkörper, bis du eine leichte Dehnung in den hinteren Oberschenkeln spürst.',
				'Hebe den Oberkörper, bis er mit den Beinen eine Linie bildet, und spanne das Gesäss an. Nicht weiter.',
				'Senke dich langsam ab und wiederhole.',
			],
		},
	},
	'jump-rope': {
		overview: {
			en: 'High-intensity full-body cardio exercise improving coordination, agility, and cardiovascular endurance.',
			de: 'Vielseitiges Ganzkörpertraining mit Seil, verbessert Ausdauer, Koordination und Kalorienverbrennung.',
		},
		instructions: {
			en: [
				'Hold the handles at hip height, elbows close to your body, the rope behind you.',
				'Turn the rope from your wrists, not from your arms.',
				'Jump just high enough for the rope to pass. Land softly on the balls of your feet with your knees slightly bent.',
				'Keep a steady rhythm for the time you want.',
			],
			de: [
				'Halte die Griffe auf Hüfthöhe, die Ellbogen nah am Körper, das Seil liegt hinter dir.',
				'Schwinge das Seil aus den Handgelenken, nicht aus den Armen.',
				'Springe nur so hoch, dass das Seil durchpasst. Lande weich auf den Fussballen, die Knie leicht gebeugt.',
				'Halte einen gleichmässigen Rhythmus für die gewünschte Dauer.',
			],
		},
	},
	'lateral-raise-dumbbell': {
		overview: {
			en: 'Isolation exercise targeting the lateral deltoids to build shoulder width and definition.',
			de: 'Seitheben mit Kurzhantel für die Deltamuskeln, fördert Schulterbreite und -stabilität.',
		},
		instructions: {
			en: [
				'Stand with dumbbells at your sides.',
				'Raise the dumbbells out to the sides until arms are parallel to the floor.',
				'Lower with control.',
			],
			de: [
				'Stehe aufrecht mit je einer Kurzhantel an den Seiten.',
				'Hebe die Kurzhanteln seitlich an, bis die Arme parallel zum Boden sind.',
				'Senke sie kontrolliert ab.',
			],
		},
	},
	'lunge-dumbbell': {
		overview: {
			en: 'Fundamental lower body exercise targeting quads, glutes, and hamstrings in a stepping pattern.',
			de: 'Ausfallschritt mit Kurzhantel für Quadrizeps, Gesäss und hintere Oberschenkel, verbessert Balance.',
		},
		instructions: {
			en: [
				'Stand holding dumbbells at your sides.',
				'Step back with one leg and lower your body until both knees are at 90 degrees.',
				'Push through your front foot back to the starting position, then switch legs.',
			],
			de: [
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten.',
				'Mache mit einem Bein einen Schritt nach hinten und senke dich, bis beide Knie 90 Grad gebeugt sind.',
				'Drücke dich mit dem vorderen Fuss zurück in die Ausgangsposition und wechsle dann das Bein.',
			],
		},
	},
	'overhead-press-dumbbell': {
		overview: {
			en: 'Overhead press with two dumbbells, seated or standing. It trains the front shoulders, with help from the side shoulders and triceps.',
			de: 'Überkopfdrücken mit zwei Kurzhanteln, sitzend oder stehend. Trainiert die vorderen Schultern, seitliche Schultern und Trizeps helfen mit.',
		},
		instructions: {
			en: [
				'Sit or stand holding dumbbells at shoulder height.',
				'Press the dumbbells overhead until arms are fully extended.',
				'Lower the dumbbells back to shoulder height with control.',
			],
			de: [
				'Sitze oder stehe aufrecht und halte die Kurzhanteln auf Schulterhöhe.',
				'Drücke die Kurzhanteln über den Kopf, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert auf Schulterhöhe ab.',
			],
		},
	},
	'plank': {
		overview: {
			en: 'Isometric core exercise holding a prone position to build ab, back, and shoulder endurance.',
			de: 'Statische Halteübung für Bauchmuskeln, Rücken und Hüfte, verbessert Rumpfstabilität und Haltung.',
		},
		instructions: {
			en: [
				'Start in a forearm plank position with elbows under shoulders.',
				'Keep your body in a straight line from head to heels.',
				'Hold the position for the desired duration.',
			],
			de: [
				'Stütze dich auf Unterarme und Zehen, die Ellbogen sind unter den Schultern.',
				'Halte den Körper von Kopf bis Fersen in einer geraden Linie, ohne dass die Hüfte absinkt.',
				'Halte die Position für die gewünschte Dauer.',
			],
		},
	},
	'pull-up': {
		overview: {
			en: 'Compound bodyweight pull with an overhand grip, targeting the lats, upper back and biceps.',
			de: 'Grundlegende Zugübung im Obergriff für Rücken, Arme und Schultern, verbessert Oberkörperkraft und Ausdauer.',
		},
		instructions: {
			en: [
				'Hang from a pull-up bar with an overhand grip, hands slightly wider than shoulder width.',
				'Pull your shoulder blades down and back and brace your core. Bend your knees and cross your ankles if the bar is low.',
				'Pull yourself up without swinging until your chin is above the bar.',
				'Pause briefly, then lower yourself with control until your arms are fully extended.',
			],
			de: [
				'Hänge dich im Obergriff an eine Klimmzugstange, die Hände etwas breiter als schulterbreit.',
				'Ziehe die Schulterblätter nach hinten unten und spanne den Rumpf an. Bei tiefer Stange beuge die Knie und kreuze die Knöchel.',
				'Ziehe dich ohne Schwung hoch, bis das Kinn über der Stange ist.',
				'Halte kurz inne und senke dich dann kontrolliert ab, bis die Arme ganz gestreckt sind.',
			],
		},
	},
	'push-up': {
		overview: {
			en: 'Fundamental bodyweight exercise targeting the chest, shoulders, triceps, and core.',
			de: 'Vielseitige Eigengewichtübung für Brust, Schultern, Trizeps und Rumpf.',
		},
		instructions: {
			en: [
				'Start in a plank position with hands slightly wider than shoulder width.',
				'Lower your body until your chest nearly touches the floor.',
				'Push back up to the starting position.',
			],
			de: [
				'Beginne im hohen Stütz, die Hände etwas breiter als schulterbreit, der Körper von Kopf bis Fersen in einer Linie.',
				'Senke den Körper, bis die Brust fast den Boden berührt.',
				'Drücke dich zurück in die Ausgangsposition.',
			],
		},
	},
	'reverse-fly-dumbbell': {
		overview: {
			en: 'Dumbbell exercise targeting the rear deltoids for improved posture and shoulder balance.',
			de: 'Reverse Flys mit Kurzhantel für die hintere Schulter und obere Rückenmuskulatur.',
		},
		instructions: {
			en: [
				'Hold a dumbbell in each hand and bend forward at the hips with a flat back. Let your arms hang down.',
				'With your elbows slightly bent, raise the dumbbells out to the sides to shoulder height.',
				'Lower with control.',
			],
			de: [
				'Halte in jeder Hand eine Kurzhantel und beuge dich mit flachem Rücken in der Hüfte nach vorn. Lass die Arme hängen.',
				'Hebe die Kurzhanteln mit leicht gebeugten Ellbogen zur Seite bis auf Schulterhöhe.',
				'Senke sie kontrolliert ab.',
			],
		},
	},
	'romanian-deadlift-dumbbell': {
		overview: {
			en: 'Hip hinge exercise with dumbbells targeting the hamstrings, glutes, and lower back.',
			de: 'Trainiert unteren Rücken, Gesäss und hintere Oberschenkel, verbessert Kraft und Muskeldefinition.',
		},
		instructions: {
			en: [
				'Stand holding dumbbells in front of your thighs.',
				'Hinge at the hips, pushing them back while keeping legs nearly straight.',
				'Lower the dumbbells along your legs until you feel a stretch in the hamstrings.',
				'Drive the hips forward to return to standing.',
			],
			de: [
				'Stehe aufrecht und halte die Kurzhanteln vor den Oberschenkeln.',
				'Beuge dich aus der Hüfte und schiebe das Gesäss nach hinten, Rücken gerade, Beine fast gestreckt.',
				'Senke die Kurzhanteln an den Beinen entlang, bis du eine Dehnung in den hinteren Oberschenkeln spürst.',
				'Schiebe die Hüfte nach vorn und richte dich wieder auf.',
			],
		},
	},
	'russian-twist': {
		overview: {
			en: 'Core exercise targeting the obliques through seated trunk rotation with or without weight.',
			de: 'Rumpfdrehung im Sitzen für die schrägen Bauchmuskeln, mit oder ohne Gewicht.',
		},
		instructions: {
			en: [
				'Sit on the floor with your knees bent. Lean back slightly with a straight back; lift your feet to make it harder.',
				'Turn your upper body to one side, then to the other. Your hips stay still.',
				'For more resistance, hold a weight in front of your chest.',
			],
			de: [
				'Setze dich mit gebeugten Knien auf den Boden. Lehne dich mit geradem Rücken leicht zurück. Mit angehobenen Füssen wird es schwerer.',
				'Drehe den Oberkörper zur einen Seite, dann zur anderen. Die Hüfte bleibt still.',
				'Für mehr Widerstand halte ein Gewicht vor der Brust.',
			],
		},
	},
	'skullcrusher-dumbbell': {
		overview: {
			en: 'Triceps exercise with dumbbells, lying on a bench. Only the elbows move.',
			de: 'Trizepsübung mit Kurzhanteln im Liegen auf einer Bank. Nur die Ellbogen bewegen sich.',
		},
		instructions: {
			en: [
				'Lie on a bench and hold the dumbbells over your chest with straight arms, palms facing each other.',
				'Bend your elbows and lower the dumbbells beside your forehead. Your upper arms stay still.',
				'Straighten your arms again.',
			],
			de: [
				'Lege dich auf eine Bank und halte die Kurzhanteln mit gestreckten Armen über der Brust, die Handflächen zueinander.',
				'Beuge die Ellbogen und senke die Kurzhanteln neben die Stirn. Die Oberarme bleiben still.',
				'Strecke die Arme wieder.',
			],
		},
	},
	'tricep-dip': {
		overview: {
			en: 'Bodyweight dip on parallel bars that strengthens the triceps, with help from the front shoulders and chest.',
			de: 'Dips am Barren mit Eigengewicht für den Trizeps, unterstützt von vorderer Schulter und Brust.',
		},
		instructions: {
			en: [
				'Grip the parallel bars and lift yourself up, keeping your torso upright.',
				'Lower your body by bending the elbows to about 90 degrees, keeping them close to your body.',
				'Push back up to the starting position.',
			],
			de: [
				'Greife die Parallelbarren und drücke dich hoch, der Oberkörper bleibt aufrecht.',
				'Senke dich, indem du die Ellbogen auf etwa 90 Grad beugst. Sie bleiben nah am Körper.',
				'Drücke dich zurück in die Ausgangsposition.',
			],
		},
	},
	'alternate-lying-floor-leg-raise': {
		overview: {
			en: 'Lying leg raise, one leg at a time. It trains the abs and hip flexors and is easier than raising both legs.',
			de: 'Beinheben im Liegen, ein Bein nach dem anderen. Trainiert Bauch und Hüftbeuger und ist leichter als mit beiden Beinen.',
		},
		instructions: {
			en: [
				'Lie on your back with your legs straight and your arms at your sides. Press your lower back into the floor.',
				'Raise one straight leg until it points straight up.',
				'Hold briefly and lower it slowly. The other leg stays on the floor.',
				'Switch legs with every rep.',
			],
			de: [
				'Lege dich auf den Rücken, die Beine gestreckt, die Arme neben dem Körper. Drücke den unteren Rücken in den Boden.',
				'Hebe ein Bein gestreckt, bis es senkrecht nach oben zeigt.',
				'Halte kurz und senke es langsam ab. Das andere Bein bleibt am Boden.',
				'Wechsle das Bein bei jeder Wiederholung.',
			],
		},
	},
	'alternate-punching': {
		overview: {
			en: 'Straight punches left and right in quick turn, without equipment. It gets the heart rate up and trains shoulders, arms and trunk.',
			de: 'Gerade Schläge im schnellen Wechsel links und rechts, ohne Gerät. Treibt den Puls hoch und trainiert Schultern, Arme und Rumpf.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart, knees soft, fists at your chin and elbows close to your body.',
				'Punch straight ahead with your right arm and turn your fist so that your palm faces the floor at the end.',
				'Pull it straight back to your chin while your left arm punches.',
				'Keep alternating in a steady rhythm. Don\'t lock your elbows.',
			],
			de: [
				'Stelle dich schulterbreit hin, die Knie locker, die Fäuste am Kinn, die Ellbogen nah am Körper.',
				'Schlage mit dem rechten Arm gerade nach vorn und drehe die Faust, sodass die Handfläche am Ende zum Boden zeigt.',
				'Ziehe ihn gerade zum Kinn zurück, während der linke Arm schlägt.',
				'Wechsle in gleichmässigem Rhythmus ab. Strecke die Ellbogen nicht ganz durch.',
			],
		},
	},
	'ankle-dorsal-flexion-articulations': {
		overview: {
			en: 'Lifting the front of the foot with the heel down. It trains the shin muscle and keeps the ankle mobile.',
			de: 'Anheben der Fussspitze bei stehender Ferse. Trainiert den Schienbeinmuskel und hält das Sprunggelenk beweglich.',
		},
		instructions: {
			en: [
				'Stand upright and hold on to something if you need to. You can also sit.',
				'Lift the front of one foot as high as you can. The heel stays on the floor.',
				'Hold for a few seconds and lower it slowly.',
				'Repeat 10–15 times, then switch feet.',
			],
			de: [
				'Stehe aufrecht und halte dich bei Bedarf fest. Es geht auch im Sitzen.',
				'Hebe die Fussspitze so hoch wie möglich. Die Ferse bleibt am Boden.',
				'Halte einige Sekunden und senke sie langsam ab.',
				'Wiederhole 10–15 Mal und wechsle dann den Fuss.',
			],
		},
	},
	'ankle-plantar-flexion-articulations': {
		overview: {
			en: 'Lifting both heels off the floor without weight. It strengthens the calves and keeps the ankles mobile.',
			de: 'Anheben beider Fersen ohne Gewicht. Kräftigt die Waden und hält die Sprunggelenke beweglich.',
		},
		instructions: {
			en: [
				'Stand with your feet hip-width apart. Hold on to a chair or wall if you need to.',
				'Raise both heels slowly, as high as you can. The balls of your feet stay on the floor.',
				'Hold for a moment and feel your calves tighten.',
				'Lower your heels slowly and repeat.',
			],
			de: [
				'Stelle die Füsse hüftbreit auf. Halte dich bei Bedarf an einem Stuhl oder einer Wand fest.',
				'Hebe beide Fersen langsam so hoch wie möglich. Die Fussballen bleiben am Boden.',
				'Halte einen Moment und spüre, wie sich die Waden anspannen.',
				'Senke die Fersen langsam ab und wiederhole.',
			],
		},
	},
	'arnold-press': {
		overview: {
			en: 'Shoulder press in which the palms turn from facing you to facing forward. It trains the front and side shoulders and the triceps.',
			de: 'Schulterdrücken, bei dem sich die Handflächen von innen nach vorn drehen. Trainiert vordere und seitliche Schultern und den Trizeps.',
		},
		instructions: {
			en: [
				'Sit or stand and hold the dumbbells in front of your shoulders, palms facing you, elbows in front of your body.',
				'Press the dumbbells up and turn your palms outwards on the way.',
				'At the top your arms are straight and your palms face forward.',
				'Lower slowly and turn your palms back towards you.',
			],
			de: [
				'Sitze oder stehe und halte die Kurzhanteln vor den Schultern, die Handflächen zeigen zu dir, die Ellbogen sind vor dem Körper.',
				'Drücke die Kurzhanteln nach oben und drehe die Handflächen dabei nach aussen.',
				'Oben sind die Arme gestreckt und die Handflächen zeigen nach vorn.',
				'Senke sie langsam ab und drehe die Handflächen wieder zu dir.',
			],
		},
	},
	'assault-bike-run': {
		overview: {
			en: 'High-intensity full-body cardio using an assault bike for endurance, strength, and calorie burning.',
			de: 'Hochintensives Ganzkörper-Ausdauertraining, das Ober- und Unterkörper gleichzeitig beansprucht.',
		},
		instructions: {
			en: [
				'Set the saddle so that your knee is still slightly bent at the lowest point. Sit upright and grip the handles.',
				'Start pedalling at an easy pace and push and pull the handles in the same rhythm.',
				'Increase your pace gradually. The harder you push, the stronger the resistance.',
				'Slow down gradually at the end to cool down.',
			],
			de: [
				'Stelle den Sattel so ein, dass das Knie am tiefsten Punkt noch leicht gebeugt ist. Setze dich aufrecht hin und greife die Griffe.',
				'Tritt in lockerem Tempo an und schiebe und ziehe die Griffe im selben Rhythmus.',
				'Steigere das Tempo allmählich. Je stärker du drückst, desto grösser wird der Widerstand.',
				'Werde am Ende allmählich langsamer.',
			],
		},
	},
	'back-pec-stretch': {
		overview: {
			en: 'Stretch for the chest and front shoulders, with the hands clasped behind the back. Good after long sitting.',
			de: 'Dehnung für Brust und vordere Schultern, die Hände sind hinter dem Rücken verschränkt. Gut nach langem Sitzen.',
		},
		instructions: {
			en: [
				'Stand upright, clasp your hands behind your back and straighten your arms.',
				'Lift your chest and raise your arms slowly until you feel a stretch in your chest and front shoulders. Don\'t arch your lower back.',
				'Hold for 20–30 seconds and breathe calmly.',
				'Lower your arms slowly and repeat.',
			],
			de: [
				'Stehe aufrecht, verschränke die Hände hinter dem Rücken und strecke die Arme.',
				'Hebe die Brust und dann langsam die Arme, bis du eine Dehnung in Brust und vorderen Schultern spürst. Geh nicht ins Hohlkreuz.',
				'Halte 20–30 Sekunden und atme ruhig.',
				'Senke die Arme langsam ab und wiederhole.',
			],
		},
	},
	'barbell-standing-calf-raise': {
		overview: {
			en: 'Barbell calf raise targeting the gastrocnemius for heavy lower leg strength training.',
			de: 'Kraftübung für die Wadenmuskulatur, verbessert Kraft, Balance und Muskeldefinition im Unterschenkel.',
		},
		instructions: {
			en: [
				'Stand with the barbell on your upper back and the balls of your feet on a step or weight plate, knees straight.',
				'Lower your heels slowly below the edge until you feel a stretch in your calves.',
				'Push up onto your toes as high as possible and hold briefly.',
			],
			de: [
				'Stelle dich mit der Langhantel auf dem oberen Rücken und den Fussballen auf eine Stufe oder Hantelscheibe, die Knie gestreckt.',
				'Senke die Fersen langsam unter die Kante, bis du eine Dehnung in den Waden spürst.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
			],
		},
	},
	'bench-dip-on-floor': {
		overview: {
			en: 'Bodyweight dip with the hands on a bench or chair behind you, targeting the triceps.',
			de: 'Dips mit den Händen auf einer Bank oder einem Stuhl hinter dem Körper, trainiert den Trizeps.',
		},
		instructions: {
			en: [
				'Sit on the edge of a bench or stable chair and place your hands next to your hips, shoulder-width apart.',
				'Extend your legs in front of you and slide off so that your back is just in front of the edge. Bend your knees to make it easier.',
				'Lower your body by bending your elbows to about 90 degrees, keeping your back close to the bench.',
				'Push back up until your arms are straight.',
			],
			de: [
				'Setze dich auf die Kante einer Bank oder eines stabilen Stuhls und stütze die Hände schulterbreit neben der Hüfte auf.',
				'Strecke die Beine nach vorn und rutsche nach vorn, sodass der Rücken knapp vor der Kante ist. Mit gebeugten Knien wird es leichter.',
				'Senke den Körper durch Beugen der Ellbogen auf etwa 90 Grad, der Rücken bleibt nah an der Bank.',
				'Drücke dich zurück nach oben, bis die Arme gestreckt sind.',
			],
		},
	},
	'bodyweight-single-leg-deadlift': {
		overview: {
			en: 'Unilateral hip hinge targeting the glutes and hamstrings while challenging single-leg balance.',
			de: 'Trainiert hintere Oberschenkel, Gesäss und Rumpf und verbessert Gleichgewicht und einseitige Kraft.',
		},
		instructions: {
			en: [
				'Stand on one leg with that knee slightly bent.',
				'Bend forward at the hips with a straight back while the free leg rises behind you in line with your torso. Your hips stay level.',
				'Go down until your torso is parallel to the floor, or as far as you can with a straight back.',
				'Come back up slowly. Finish your reps, then switch legs.',
			],
			de: [
				'Stelle dich auf ein Bein, das Knie leicht gebeugt.',
				'Beuge dich mit geradem Rücken aus der Hüfte nach vorn, das freie Bein hebt sich hinten in einer Linie mit dem Oberkörper. Die Hüfte dreht sich nicht auf.',
				'Gehe so tief, bis der Oberkörper parallel zum Boden ist, oder so weit es mit geradem Rücken geht.',
				'Komm langsam wieder hoch. Mache alle Wiederholungen und wechsle dann das Bein.',
			],
		},
	},
	'mountain-climber': {
		overview: {
			en: 'Bodyweight core exercise in a push-up position, the knees driving towards the chest in turn. Faster, it becomes conditioning.',
			de: 'Rumpfübung in der Liegestützposition, die Knie ziehen abwechselnd zur Brust. Schneller ausgeführt ein Konditionstraining.',
		},
		instructions: {
			en: [
				'Start in a push-up position, hands under your shoulders and your body in a straight line.',
				'Pull one knee towards your chest without lifting your hips.',
				'Switch legs in a quick, steady rhythm. Keep your core engaged and your shoulders over your hands.',
			],
			de: [
				'Beginne in der Liegestützposition, Hände unter den Schultern, der Körper bildet eine gerade Linie.',
				'Ziehe ein Knie zur Brust, ohne die Hüfte anzuheben.',
				'Wechsle die Beine in einem schnellen, gleichmässigen Rhythmus. Der Rumpf ist angespannt, die Schultern bleiben über den Händen.',
			],
		},
	},
	'bridge-pose-setu-bandhasana': {
		overview: {
			en: 'Yoga backbend that stretches the chest, neck, and spine while strengthening the glutes and thighs.',
			de: 'Yoga-Rückbeuge, die Brust und Wirbelsäule dehnt und Gesäss und Oberschenkel kräftigt.',
		},
		instructions: {
			en: [
				'Lie on your back with your knees bent, feet hip-width apart and close to your seat, arms beside your body.',
				'Press your feet, arms and shoulders into the floor and lift your hips.',
				'Keep your thighs parallel and your knees above your heels.',
				'Hold for a few breaths, then lower your back slowly to the floor.',
			],
			de: [
				'Lege dich auf den Rücken, die Knie gebeugt, die Füsse hüftbreit und nah am Gesäss, die Arme neben dem Körper.',
				'Drücke Füsse, Arme und Schultern in den Boden und hebe die Hüfte.',
				'Halte die Oberschenkel parallel und die Knie über den Fersen.',
				'Halte einige Atemzüge und senke den Rücken dann langsam zum Boden.',
			],
		},
	},
	'burpee': {
		overview: {
			en: 'Squat, push-up and jump in one flowing movement. It works the whole body and quickly raises the heart rate.',
			de: 'Kniebeuge, Liegestütz und Sprung in einer fliessenden Bewegung. Fordert den ganzen Körper und treibt den Puls schnell hoch.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart. Squat down and place your hands on the floor in front of your feet.',
				'Jump or step your feet back until your body is in a straight line.',
				'Do one push-up.',
				'Jump your feet back to your hands, land on your whole feet, then jump up with your arms overhead.',
			],
			de: [
				'Stelle dich schulterbreit hin. Gehe in die Hocke und setze die Hände vor den Füssen auf den Boden.',
				'Springe oder gehe mit den Füssen nach hinten, bis der Körper eine gerade Linie bildet.',
				'Mache einen Liegestütz.',
				'Springe mit den Füssen zu den Händen, lande auf dem ganzen Fuss und springe dann mit den Armen über dem Kopf hoch.',
			],
		},
	},
	'butt-kicks': {
		overview: {
			en: 'Dynamic cardio exercise kicking heels to glutes for hamstring activation and cardiovascular warm-up.',
			de: 'Dynamische Aufwärmübung, die die hintere Oberschenkelmuskulatur aktiviert und die Herzfrequenz steigert.',
		},
		instructions: {
			en: [
				'Start jogging in place, lifting your heels as high as they can go, aiming to kick your glutes with your heels on each lift.',
				'Keep your upper body as still as possible and your hands at waist level, swinging them in motion with your legs.',
				'Make sure your knees are pointing towards the floor as you lift your legs, not out in front.',
				'Continue this exercise for a set amount of time, usually around 30 seconds to a minute, depending on your fitness level.',
			],
			de: [
				'Jogge auf der Stelle und hebe die Fersen so hoch wie möglich – versuche, mit den Fersen das Gesäss zu berühren.',
				'Halte den Oberkörper so ruhig wie möglich, Hände auf Hüfthöhe, und schwinge sie im Rhythmus der Beine.',
				'Achte darauf, dass die Knie nach unten zeigen und nicht nach vorn.',
				'Führe die Übung für eine bestimmte Dauer durch, je nach Fitnesslevel etwa 30 Sekunden bis eine Minute.',
			],
		},
	},
	'butterfly-yoga-pose': {
		overview: {
			en: 'Seated yoga pose opening the hips and groin to improve flexibility and inner thigh mobility.',
			de: 'Yoga-Haltung im Sitzen, die Hüfte und Leiste öffnet und die Innenseiten der Oberschenkel dehnt.',
		},
		instructions: {
			en: [
				'Sit upright on the floor and bring the soles of your feet together. Let your knees fall out to the sides.',
				'Hold your feet and keep your back straight.',
				'Press your thighs down gently with your elbows until you feel a stretch in your inner thighs. Don\'t bounce.',
				'Hold for 30–60 seconds and breathe deeply.',
			],
			de: [
				'Setze dich aufrecht auf den Boden und lege die Fusssohlen aneinander. Lass die Knie nach aussen sinken.',
				'Halte die Füsse fest und den Rücken gerade.',
				'Drücke die Oberschenkel sanft mit den Ellbogen nach unten, bis du eine Dehnung an den Innenseiten spürst. Wippe nicht.',
				'Halte 30–60 Sekunden und atme tief.',
			],
		},
	},
	'calf-stretch-wall': {
		overview: {
			en: 'Wall-supported calf stretch targeting the gastrocnemius and soleus for improved lower leg flexibility.',
			de: 'Einfache Wadendehnung an der Wand zur Verbesserung der Flexibilität und Vorbeugung von Unterschenkelverletzungen.',
		},
		instructions: {
			en: [
				'Stand facing a wall with your hands against it at shoulder height.',
				'Step one foot back, keeping it straight with the heel on the ground.',
				'Lean into the wall until you feel a stretch in your back calf.',
				'Hold for 20–30 seconds, then switch legs.',
			],
			de: [
				'Stelle dich vor eine Wand und lege die Hände auf Schulterhöhe an die Wand.',
				'Stelle einen Fuss nach hinten, das Bein ist gestreckt und die Ferse am Boden.',
				'Lehne dich zur Wand, bis du eine Dehnung in der hinteren Wade spürst.',
				'Halte 20–30 Sekunden und wechsle dann das Bein.',
			],
		},
	},
	'calf-stretch-rope': {
		overview: {
			en: 'Calf stretch using a rope to target the gastrocnemius with controlled tension.',
			de: 'Wadendehnung mit Seil oder Widerstandsband zur Verbesserung der Flexibilität und Vorbeugung von Verletzungen.',
		},
		instructions: {
			en: [
				'Sit on the floor with one leg straight. Loop a rope, strap or towel around the ball of that foot and hold both ends.',
				'Pull gently until your toes come towards you and you feel a stretch in your calf. Your knee stays straight.',
				'Hold for 20–30 seconds.',
				'Release and repeat 2–3 times, then switch legs.',
			],
			de: [
				'Setze dich mit einem gestreckten Bein auf den Boden. Lege ein Seil, einen Gurt oder ein Handtuch um den Fussballen und halte beide Enden.',
				'Ziehe sanft, bis die Zehen zu dir kommen und du eine Dehnung in der Wade spürst. Das Knie bleibt gestreckt.',
				'Halte 20–30 Sekunden.',
				'Löse die Spannung, wiederhole 2–3 Mal und wechsle dann das Bein.',
			],
		},
	},
	'calves-stretch': {
		overview: {
			en: 'Calf stretch targeting the gastrocnemius and soleus to improve lower leg flexibility.',
			de: 'Dehnt Gastrocnemius und Soleus, ideal für Sportler und alle, die viel auf den Beinen sind.',
		},
		instructions: {
			en: [
				'Stand in a staggered stance, right foot behind.',
				'Slowly bend your left knee, keeping your right knee straight and your right heel on the ground.',
				'Keep your back straight, hips forward and feet pointing ahead until you feel the stretch along your right calf.',
				'Hold for 20 to 30 seconds, then switch legs. Repeat 2 to 3 times per side.',
			],
			de: [
				'Stelle dich in Schrittstellung, der rechte Fuss ist hinten.',
				'Beuge langsam das linke Knie, das rechte Knie bleibt gestreckt und die rechte Ferse am Boden.',
				'Rücken gerade, Hüfte nach vorn, Füsse zeigen geradeaus, bis du die Dehnung in der rechten Wade spürst.',
				'Halte 20–30 Sekunden und wechsle dann die Seite. Wiederhole 2–3 Mal pro Seite.',
			],
		},
	},
	'chin-ups-neutral': {
		overview: {
			en: 'Pull-up on parallel handles with the palms facing each other, targeting the lats and biceps. Easy on the wrists and shoulders.',
			de: 'Klimmzug an parallelen Griffen, die Handflächen zeigen zueinander. Trainiert Rücken und Bizeps und schont Handgelenke und Schultern.',
		},
		instructions: {
			en: [
				'Hang from two parallel handles with your palms facing each other, arms straight.',
				'Pull yourself up with your chest lifted and your elbows close to your body until your chin is above the handles.',
				'Pause briefly, then lower yourself slowly until your arms are straight.',
			],
			de: [
				'Hänge dich mit gestreckten Armen an zwei parallele Griffe, die Handflächen zeigen zueinander.',
				'Ziehe dich mit gehobener Brust und den Ellbogen nah am Körper hoch, bis das Kinn über den Griffen ist.',
				'Halte kurz inne und senke dich dann langsam ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'circles-arm': {
		overview: {
			en: 'Arm circle exercise targeting all three deltoid heads for shoulder warm-up and mobility.',
			de: 'Einfache Übung für Schultern und Arme, verbessert Beweglichkeit und Oberkörperflexibilität.',
		},
		instructions: {
			en: [
				'Stand upright and stretch both arms out to the sides at shoulder height.',
				'Make slow circles with straight arms, starting small and gradually getting bigger.',
				'After about 30 seconds, reverse the direction.',
				'Lower your arms, rest and repeat for the desired number of sets.',
				'Variations: one arm at a time with big circles, or both arms half a turn apart.',
			],
			de: [
				'Stehe aufrecht und strecke beide Arme auf Schulterhöhe zur Seite.',
				'Kreise langsam mit gestreckten Armen, beginne klein und vergrössere die Kreise allmählich.',
				'Wechsle nach etwa 30 Sekunden die Richtung.',
				'Senke die Arme, mache eine Pause und wiederhole für die gewünschte Anzahl Sätze.',
				'Varianten: nur ein Arm mit grossen Kreisen, oder beide Arme um eine halbe Drehung versetzt.',
			],
		},
	},
	'circles-knee-stretch': {
		overview: {
			en: 'Mobility exercise for the hips: you stand on one leg and draw circles with the other, raised knee.',
			de: 'Mobilitätsübung für die Hüfte: Du stehst auf einem Bein und zeichnest mit dem anderen, angehobenen Knie Kreise.',
		},
		instructions: {
			en: [
				'Stand on your left leg and hold on to something if you need to. Raise your right knee to hip height or higher, back straight.',
				'Draw small circles in the air with your knee. The movement comes from your hip.',
				'Change direction after 10–15 seconds.',
				'Lower your leg and repeat on the other side.',
			],
			de: [
				'Stehe auf dem linken Bein und halte dich bei Bedarf fest. Hebe das rechte Knie auf Hüfthöhe oder höher, der Rücken ist gerade.',
				'Zeichne mit dem Knie kleine Kreise in die Luft. Die Bewegung kommt aus der Hüfte.',
				'Wechsle nach 10–15 Sekunden die Richtung.',
				'Senke das Bein ab und wiederhole auf der anderen Seite.',
			],
		},
	},
	'clap-push-up': {
		overview: {
			en: 'Explosive push-up variation that builds upper body power and fast-twitch muscle activation.',
			de: 'Plyometrische Liegestütz-Variante, die Oberkörperkraft und Explosivkraft verbessert.',
		},
		instructions: {
			en: [
				'Start in a push-up position, hands slightly wider than your shoulders, body in a straight line.',
				'Lower your chest to just above the floor.',
				'Push off so hard that your hands leave the floor, and clap under your chest.',
				'Land softly on both hands with bent elbows and go straight into the next rep.',
			],
			de: [
				'Beginne in der Liegestützposition, die Hände etwas breiter als schulterbreit, der Körper in einer Linie.',
				'Senke die Brust bis knapp über den Boden.',
				'Drücke dich so kräftig ab, dass die Hände den Boden verlassen, und klatsche unter der Brust.',
				'Lande weich mit gebeugten Ellbogen auf beiden Händen und gehe direkt in die nächste Wiederholung.',
			],
		},
	},
	'close-grip-push-up': {
		overview: {
			en: 'Push-up with the hands at shoulder width and the elbows along the body. It shifts the work from the chest to the triceps.',
			de: 'Liegestütz mit schulterbreiten Händen und den Ellbogen am Körper. Verlagert die Arbeit von der Brust auf den Trizeps.',
		},
		instructions: {
			en: [
				'Start in a push-up position with your hands directly under your shoulders, body in a straight line from head to heels.',
				'Lower your body with your elbows close to your sides until your chest is just above the floor.',
				'Push back up until your arms are straight. Your core stays tight.',
			],
			de: [
				'Beginne in der Liegestützposition, die Hände direkt unter den Schultern, der Körper von Kopf bis Fersen in einer Linie.',
				'Senke den Körper mit den Ellbogen nah an den Seiten, bis die Brust knapp über dem Boden ist.',
				'Drücke dich hoch, bis die Arme gestreckt sind. Der Rumpf bleibt angespannt.',
			],
		},
	},
	'cobra-push-up': {
		overview: {
			en: 'Press-up from lying face down, hips on the floor. It trains chest and triceps and stretches the abs.',
			de: 'Hochdrücken aus der Bauchlage, die Hüfte bleibt am Boden. Trainiert Brust und Trizeps und dehnt den Bauch.',
		},
		instructions: {
			en: [
				'Lie face down with your legs straight and your hands beside your chest.',
				'Push your chest up and straighten your arms as far as your hips stay on the floor. Keep your shoulders away from your ears.',
				'Hold for a moment.',
				'Lower your chest slowly to just above the floor and repeat. Stop if your lower back hurts.',
			],
			de: [
				'Lege dich auf den Bauch, die Beine gestreckt, die Hände neben der Brust.',
				'Drücke die Brust hoch und strecke die Arme so weit, wie die Hüfte am Boden bleibt. Ziehe die Schultern nicht zu den Ohren.',
				'Halte einen Moment.',
				'Senke die Brust langsam bis knapp über den Boden und wiederhole. Höre auf, wenn der untere Rücken schmerzt.',
			],
		},
	},
	'commando-pull-up': {
		overview: {
			en: 'Pull-up along the bar with one hand in front of the other; your head passes the bar left and right in turn. It trains lats and biceps.',
			de: 'Klimmzug längs zur Stange, eine Hand vor der anderen; der Kopf geht abwechselnd links und rechts an der Stange vorbei. Trainiert Latissimus und Bizeps.',
		},
		instructions: {
			en: [
				'Stand sideways under the bar, so that you look along it. Grip it with one hand directly in front of the other, palms facing each other.',
				'Hang with straight arms and pull yourself up until one shoulder is at the bar, your head beside it.',
				'Lower yourself with control, without swinging.',
				'Pull up to the other side of the bar. Swap your hands after each set.',
			],
			de: [
				'Stelle dich so unter die Stange, dass du an ihr entlang schaust. Greife sie mit einer Hand direkt vor der anderen, die Handflächen zueinander.',
				'Hänge mit gestreckten Armen und ziehe dich hoch, bis eine Schulter an der Stange ist, der Kopf daneben.',
				'Senke dich kontrolliert und ohne Schwung ab.',
				'Ziehe dich zur anderen Seite der Stange hoch. Tausche die Hände nach jedem Satz.',
			],
		},
	},
	'cow-stretch': {
		overview: {
			en: 'Slow alternation between an arched and a rounded back on all fours. It loosens the spine and relieves tension in the back.',
			de: 'Langsamer Wechsel zwischen Hohlkreuz und rundem Rücken im Vierfüsslerstand. Lockert die Wirbelsäule und löst Verspannungen im Rücken.',
		},
		instructions: {
			en: [
				'Start on all fours with wrists under shoulders and knees under hips.',
				'Inhale and drop your belly towards the floor, arching your back and lifting your head.',
				'Exhale and round your spine towards the ceiling, tucking your chin.',
				'Alternate between the two positions for the desired duration.',
			],
			de: [
				'Beginne im Vierfüsslerstand, die Handgelenke unter den Schultern, die Knie unter der Hüfte.',
				'Atme ein, senke den Bauch Richtung Boden, lass den Rücken durchhängen und hebe den Kopf.',
				'Atme aus, runde den Rücken zur Decke und ziehe das Kinn zur Brust.',
				'Wechsle für die gewünschte Dauer zwischen beiden Positionen.',
			],
		},
	},
	'cross-body-hammer-curl': {
		overview: {
			en: 'Dumbbell curl across the body to the opposite shoulder, thumb up. It trains the brachioradialis in the forearm and the biceps.',
			de: 'Curl quer vor dem Körper zur gegenüberliegenden Schulter, der Daumen zeigt nach oben. Trainiert den Oberarmspeichenmuskel und den Bizeps.',
		},
		instructions: {
			en: [
				'Stand with a dumbbell in each hand, arms at your sides, palms facing your body.',
				'Curl one dumbbell across your body towards the opposite shoulder. Your palm faces your torso and your upper arm stays still.',
				'Hold briefly, then lower it slowly.',
				'Alternate arms, or finish all reps on one side first.',
			],
			de: [
				'Stehe mit je einer Kurzhantel an den Seiten, die Handflächen zeigen zum Körper.',
				'Hebe eine Kurzhantel vor dem Körper zur gegenüberliegenden Schulter. Die Handfläche zeigt zum Oberkörper, der Oberarm bleibt still.',
				'Halte kurz und senke sie dann langsam ab.',
				'Wechsle die Arme ab oder mache zuerst alle Wiederholungen auf einer Seite.',
			],
		},
	},
	'decline-push-up': {
		overview: {
			en: 'Push-up with the feet on a bench or step. Harder than on the floor, with more work for the upper chest and front shoulders.',
			de: 'Liegestütz mit den Füssen auf einer Bank oder Stufe. Schwerer als am Boden, mit mehr Arbeit für obere Brust und vordere Schultern.',
		},
		instructions: {
			en: [
				'Place your hands on the floor slightly wider than your shoulders and your toes on a bench or step. Your body forms a straight line.',
				'Lower yourself until your chest is just above the floor.',
				'Push back up until your arms are straight. Don\'t let your hips sag.',
			],
			de: [
				'Setze die Hände etwas breiter als schulterbreit auf den Boden und die Zehen auf eine Bank oder Stufe. Der Körper bildet eine gerade Linie.',
				'Senke dich, bis die Brust knapp über dem Boden ist.',
				'Drücke dich hoch, bis die Arme gestreckt sind. Die Hüfte hängt nicht durch.',
			],
		},
	},
	'diamond-push-up': {
		overview: {
			en: 'Push-up with the hands close together in a diamond shape, for maximum triceps emphasis.',
			de: 'Liegestütz mit eng in Diamantform gesetzten Händen, betont den Trizeps.',
		},
		instructions: {
			en: [
				'Start in a push-up position with your hands under your chest, thumbs and index fingers forming a diamond.',
				'Breathe in and lower your body, back straight and core engaged, until your chest is just above the floor.',
				'Keep your elbows close to your body, not flaring out.',
				'Breathe out and push back up, keeping your body in a straight line.',
			],
			de: [
				'Beginne in der Liegestützposition, die Hände unter der Brust, Daumen und Zeigefinger bilden eine Diamantform.',
				'Atme ein und senke den Körper mit geradem Rücken und angespanntem Rumpf, bis die Brust knapp über dem Boden ist.',
				'Halte die Ellbogen nah am Körper.',
				'Atme aus und drücke dich zurück nach oben, der Körper bleibt in einer Linie.',
			],
		},
	},
	'donkey-calf-raise': {
		overview: {
			en: 'Calf raise variation in a bent-over position to target the gastrocnemius with a deep stretch.',
			de: 'Wadenheben mit nach vorn gebeugtem Oberkörper. Trainiert die Waden unter starker Dehnung.',
		},
		instructions: {
			en: [
				'Stand with the balls of your feet on a step. Bend forward at the hips and rest your hands or forearms on a bench.',
				'Lower your heels slowly below the edge until you feel a stretch in your calves.',
				'Push up onto your toes as high as possible. Your knees stay straight.',
				'Lower slowly and repeat.',
			],
			de: [
				'Stelle dich mit den Fussballen auf eine Stufe. Beuge dich aus der Hüfte nach vorn und stütze Hände oder Unterarme auf eine Bank.',
				'Senke die Fersen langsam unter die Kante, bis du eine Dehnung in den Waden spürst.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen. Die Knie bleiben gestreckt.',
				'Senke dich langsam ab und wiederhole.',
			],
		},
	},
	'downward-facing-dog': {
		overview: {
			en: 'Yoga inversion stretching the hamstrings, calves, and shoulders while strengthening the arms and core.',
			de: 'Yoga-Haltung in Form eines umgekehrten V. Dehnt hintere Oberschenkel, Waden und Schultern und kräftigt Arme und Rumpf.',
		},
		instructions: {
			en: [
				'Start on all fours, hands under your shoulders, fingers spread wide.',
				'Tuck your toes, push your hips up and back and straighten your legs. Your body forms an upside-down V.',
				'Keep your back flat and your head between your arms. Press your heels towards the floor. Bend your knees a little if your back rounds.',
				'Hold for a few breaths, then return to all fours.',
			],
			de: [
				'Beginne im Vierfüsslerstand, die Hände unter den Schultern, die Finger gespreizt.',
				'Stelle die Zehen auf, schiebe die Hüfte nach hinten oben und strecke die Beine. Der Körper bildet ein umgekehrtes V.',
				'Halte den Rücken flach und den Kopf zwischen den Armen. Drücke die Fersen Richtung Boden. Beuge die Knie etwas, wenn der Rücken rund wird.',
				'Halte einige Atemzüge und kehre dann in den Vierfüsslerstand zurück.',
			],
		},
	},
	'dumbbell-burpee': {
		overview: {
			en: 'Burpee with the hands on two dumbbells, which are lifted overhead at the end. It works legs, shoulders and trunk and raises the heart rate.',
			de: 'Burpee mit den Händen auf zwei Kurzhanteln, die am Ende über den Kopf gehen. Fordert Beine, Schultern und Rumpf und treibt den Puls hoch.',
		},
		instructions: {
			en: [
				'Stand with a dumbbell in each hand. Squat down and place them on the floor in front of your feet.',
				'Keep your hands on the dumbbells and jump your feet back until your body is in a straight line.',
				'Jump your feet back to your hands.',
				'Stand up with a flat back, bring the dumbbells to your shoulders and press them overhead. Lower them to your sides.',
			],
			de: [
				'Stehe mit einer Kurzhantel in jeder Hand. Gehe in die Hocke und setze sie vor den Füssen auf den Boden.',
				'Lass die Hände auf den Kurzhanteln und springe mit den Füssen nach hinten, bis der Körper eine gerade Linie bildet.',
				'Springe mit den Füssen zurück zu den Händen.',
				'Stehe mit flachem Rücken auf, bringe die Kurzhanteln zu den Schultern und drücke sie über den Kopf. Senke sie an die Seiten.',
			],
		},
	},
	'dumbbell-clean-and-press': {
		overview: {
			en: 'Compound dumbbell movement combining a clean and overhead press for full-body power and strength.',
			de: 'Verbundübung für Schultern, Rücken, Hüfte und Beine – trainiert Ganzkörperkraft und Explosivität.',
		},
		instructions: {
			en: [
				'Stand with your feet hip-width apart, a dumbbell in each hand at your sides.',
				'Bend your hips and knees slightly, then straighten them explosively and bring the dumbbells to your shoulders close to your body.',
				'Press the dumbbells overhead until your arms are straight. Don\'t arch your back.',
				'Lower them to your shoulders, then to your sides.',
			],
			de: [
				'Stelle dich hüftbreit hin, in jeder Hand eine Kurzhantel an den Seiten.',
				'Beuge Hüfte und Knie leicht, strecke sie explosiv und bringe die Kurzhanteln nah am Körper zu den Schultern.',
				'Drücke die Kurzhanteln über den Kopf, bis die Arme gestreckt sind. Geh nicht ins Hohlkreuz.',
				'Senke sie zu den Schultern und dann an die Seiten.',
			],
		},
	},
	'dumbbell-decline-one-arm-hammer-press': {
		overview: {
			en: 'Decline single-arm dumbbell press with neutral grip targeting the lower chest.',
			de: 'Einarmige Brustübung im Hammergriff auf der Negativ-Schrägbank für die untere Brust und Trizeps.',
		},
		instructions: {
			en: [
				'Lie on a decline bench with your legs secured. Hold a dumbbell over your chest with a straight arm, palm facing inwards.',
				'Lower it slowly to the side of your chest, elbow close to your body.',
				'Press it back up until your arm is almost straight. Your torso doesn\'t turn.',
				'Finish your reps, then switch arms.',
			],
			de: [
				'Lege dich auf eine Negativbank, die Beine sind gesichert. Halte eine Kurzhantel mit gestrecktem Arm über der Brust, die Handfläche zeigt nach innen.',
				'Senke sie langsam neben die Brust, der Ellbogen bleibt nah am Körper.',
				'Drücke sie hoch, bis der Arm fast gestreckt ist. Der Oberkörper dreht sich nicht mit.',
				'Mache alle Wiederholungen und wechsle dann den Arm.',
			],
		},
	},
	'dumbbell-incline-one-arm-hammer-press': {
		overview: {
			en: 'Incline press with one dumbbell and the palm facing inwards. It trains the upper chest, front shoulder and triceps one side at a time.',
			de: 'Schrägbankdrücken mit einer Kurzhantel, die Handfläche zeigt nach innen. Trainiert obere Brust, vordere Schulter und Trizeps einseitig.',
		},
		instructions: {
			en: [
				'Set the bench to 30–45 degrees and lie back. Hold a dumbbell over your shoulder with a straight arm, palm facing inwards.',
				'Lower it slowly beside your upper chest until your elbow is bent to about 90 degrees.',
				'Press it back up. Your torso doesn\'t turn.',
				'Finish your reps, then switch arms.',
			],
			de: [
				'Stelle die Bank auf 30–45 Grad und lehne dich zurück. Halte eine Kurzhantel mit gestrecktem Arm über der Schulter, die Handfläche zeigt nach innen.',
				'Senke sie langsam neben die obere Brust, bis der Ellbogen etwa 90 Grad gebeugt ist.',
				'Drücke sie wieder hoch. Der Oberkörper dreht sich nicht mit.',
				'Mache alle Wiederholungen und wechsle dann den Arm.',
			],
		},
	},
	'dumbbell-jumping-squat': {
		overview: {
			en: 'Explosive dumbbell squat variation for lower body power and plyometric conditioning.',
			de: 'Explosive Kniebeuge mit Kurzhanteln, die Unterkörperkraft, Schnelligkeit und Ausdauer kombiniert.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart, a light dumbbell in each hand at your sides.',
				'Squat down until your thighs are about parallel to the floor, chest up.',
				'Jump up explosively; the dumbbells swing up to your shoulders.',
				'Land softly on the balls of your feet and go straight into the next squat.',
			],
			de: [
				'Stelle dich schulterbreit hin, in jeder Hand eine leichte Kurzhantel an den Seiten.',
				'Gehe in die Hocke, bis die Oberschenkel etwa parallel zum Boden sind, die Brust bleibt oben.',
				'Springe explosiv hoch; die Kurzhanteln schwingen bis zu den Schultern.',
				'Lande weich auf den Fussballen und gehe direkt in die nächste Kniebeuge.',
			],
		},
	},
	'dumbbell-single-leg-calf-raise': {
		overview: {
			en: 'Unilateral calf exercise with a dumbbell for balanced calf strength and improved stability.',
			de: 'Einbeinige Wadenübung mit Kurzhantel für Balance, Kraft und Muskeldefinition.',
		},
		instructions: {
			en: [
				'Stand on your right foot with a dumbbell in your right hand. Hold on to something with your left hand.',
				'Raise your right heel slowly, as high as possible.',
				'Pause at the top, then lower it slowly.',
				'Finish your reps, then switch sides.',
			],
			de: [
				'Stelle dich auf den rechten Fuss, eine Kurzhantel in der rechten Hand. Halte dich mit der linken fest.',
				'Hebe die rechte Ferse langsam so hoch wie möglich.',
				'Halte oben kurz inne und senke sie dann langsam ab.',
				'Mache alle Wiederholungen und wechsle dann die Seite.',
			],
		},
	},
	'dumbbell-side-bend': {
		overview: {
			en: 'Standing dumbbell exercise targeting the obliques through lateral trunk flexion.',
			de: 'Seitbeuge im Stehen mit einer Kurzhantel für die schrägen Bauchmuskeln.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart, a dumbbell in one hand and the other hand on your waist.',
				'Bend sideways towards the dumbbell as far as is comfortable. Don\'t lean forward or back.',
				'Use your side abs to come back up.',
				'Finish your reps, then switch sides.',
			],
			de: [
				'Stelle dich schulterbreit hin, eine Kurzhantel in einer Hand, die andere Hand an der Taille.',
				'Neige den Oberkörper zur Seite der Kurzhantel, so weit es angenehm ist. Weiche nicht nach vorn oder hinten aus.',
				'Richte dich mit den seitlichen Bauchmuskeln wieder auf.',
				'Mache alle Wiederholungen und wechsle dann die Seite.',
			],
		},
	},
	'dumbbell-stiff-leg-deadlift': {
		overview: {
			en: 'Dumbbell hip hinge with nearly straight legs, targeting the hamstrings, glutes and lower back.',
			de: 'Trainiert hintere Oberschenkel, Gesäss und unteren Rücken – fördert Kraft und Rumpfstabilität.',
		},
		instructions: {
			en: [
				'Stand with a dumbbell in each hand in front of your thighs, legs straight or with a slight bend in the knees.',
				'Bend at the hips and lower the dumbbells close to your body until you feel a stretch in your hamstrings. Keep your back straight and your chest up.',
				'Pause briefly at the bottom.',
				'Push your hips forward and lift your torso back to the starting position.',
			],
			de: [
				'Stehe mit je einer Kurzhantel vor den Oberschenkeln, Beine gestreckt oder leicht gebeugt.',
				'Beuge dich in der Hüfte und senke die Kurzhanteln nah am Körper, bis du eine Dehnung in den hinteren Oberschenkeln spürst. Rücken gerade, Brust oben.',
				'Halte am tiefsten Punkt kurz inne.',
				'Drücke die Hüfte nach vorn und richte den Oberkörper wieder auf.',
			],
		},
	},
	'elbow-flexor-stretch': {
		overview: {
			en: 'Stretch for the inside of the forearm. Good after lifting, climbing or long typing.',
			de: 'Dehnung für die Innenseite des Unterarms. Gut nach Krafttraining, Klettern oder langem Tippen.',
		},
		instructions: {
			en: [
				'Stretch one arm out in front of you, elbow straight, palm facing up.',
				'With your other hand, pull the fingers gently down and towards you until you feel a stretch on the inside of your forearm.',
				'Hold for 20–30 seconds.',
				'Switch arms and repeat.',
			],
			de: [
				'Strecke einen Arm nach vorn, der Ellbogen ist gestreckt, die Handfläche zeigt nach oben.',
				'Ziehe mit der anderen Hand die Finger sanft nach unten und zu dir, bis du eine Dehnung an der Innenseite des Unterarms spürst.',
				'Halte 20–30 Sekunden.',
				'Wechsle den Arm und wiederhole.',
			],
		},
	},
	'elbow-up-and-down-dynamic-plank': {
		overview: {
			en: 'Dynamic plank transitioning between forearms and hands to target the core, shoulders, and triceps.',
			de: 'Dynamische Plank-Variante, die Rumpf, Arme und Schultern trainiert.',
		},
		instructions: {
			en: [
				'Start in a forearm plank, elbows under your shoulders, body in a straight line.',
				'Place one hand under your shoulder, then the other, and push up to straight arms.',
				'Lower yourself back onto one forearm, then the other. Your hips stay as still as possible.',
				'Start with the other arm each time.',
			],
			de: [
				'Beginne im Unterarmstütz, die Ellbogen unter den Schultern, der Körper in einer geraden Linie.',
				'Setze eine Hand unter die Schulter, dann die andere, und drücke dich auf gestreckte Arme hoch.',
				'Senke dich zurück auf einen Unterarm, dann auf den anderen. Die Hüfte bleibt möglichst ruhig.',
				'Beginne jedes Mal mit dem anderen Arm.',
			],
		},
	},
	'elbows-back-stretch': {
		overview: {
			en: 'Upper body stretch targeting the chest and shoulders by pulling the elbows back to improve posture.',
			de: 'Dehnung für Brust und vordere Schultern, verbessert die Oberkörperhaltung.',
		},
		instructions: {
			en: [
				'Stand upright and place your hands on your lower back.',
				'Pull your elbows back and squeeze your shoulder blades together until you feel a stretch in your chest. Don\'t arch your lower back.',
				'Hold for 20–30 seconds.',
				'Release and repeat.',
			],
			de: [
				'Stehe aufrecht und lege die Hände auf den unteren Rücken.',
				'Ziehe die Ellbogen nach hinten und die Schulterblätter zusammen, bis du eine Dehnung in der Brust spürst. Geh nicht ins Hohlkreuz.',
				'Halte 20–30 Sekunden.',
				'Löse die Dehnung und wiederhole.',
			],
		},
	},
	'elevated-push-up': {
		overview: {
			en: 'Push-up with each hand on a block, so the chest sinks lower than the hands and the chest muscles work over a longer range.',
			de: 'Liegestütz mit den Händen auf zwei Blöcken. Die Brust sinkt tiefer als die Hände und arbeitet über einen grösseren Bewegungsumfang.',
		},
		instructions: {
			en: [
				'Place two sturdy blocks or push-up handles slightly wider than shoulder-width and put one hand on each. Your body forms a straight line from head to heels.',
				'Lower your chest between the blocks until you feel a stretch, as deep as your shoulders allow without pain.',
				'Push back up until your arms are straight, keeping your core engaged.',
			],
			de: [
				'Stelle zwei stabile Blöcke oder Liegestützgriffe etwas breiter als schulterbreit auf und setze je eine Hand darauf. Der Körper bildet eine gerade Linie von Kopf bis Fersen.',
				'Senke die Brust zwischen die Blöcke, bis du eine Dehnung spürst, so tief, wie es die Schultern ohne Schmerzen erlauben.',
				'Drücke dich zurück nach oben, bis die Arme gestreckt sind, der Rumpf bleibt angespannt.',
			],
		},
	},
	'feet-ankles-rotation-stretch': {
		overview: {
			en: 'Ankle and foot mobility exercise using circular rotations to improve flexibility and joint health.',
			de: 'Mobilitätsübung für Füsse und Sprunggelenke, verbessert Beweglichkeit und beugt Verletzungen vor.',
		},
		instructions: {
			en: [
				'Lift one foot off the ground and keep your leg either straight or slightly bent at the knee, depending on your comfort level.',
				'Begin to rotate your foot in a circular motion, moving it clockwise for about 10 rotations.',
				'After completing the clockwise rotations, switch to counter-clockwise rotations for another 10 times.',
				'Lower your foot back to the ground and repeat the same process with your other foot.',
			],
			de: [
				'Hebe einen Fuss vom Boden ab, das Bein gestreckt oder leicht gebeugt.',
				'Bewege den Fuss kreisförmig – etwa 10 Umdrehungen im Uhrzeigersinn.',
				'Wechsle die Richtung und kreise 10 Mal gegen den Uhrzeigersinn.',
				'Setze den Fuss ab und wiederhole mit dem anderen Fuss.',
			],
		},
	},
	'feet-ankles-stretch': {
		overview: {
			en: 'Mobility exercise to improve ankle flexibility and foot stability.',
			de: 'Dehnung für Füsse und Sprunggelenke zur Verbesserung der Flexibilität und Fussgesundheit.',
		},
		instructions: {
			en: [
				'Sit with your legs stretched out in front of you.',
				'Slowly extend your feet forward, pointing your toes away from your body as far as you can comfortably go.',
				'Hold this position for about 20-30 seconds, feeling a gentle stretch in your ankles and the arches of your feet.',
				'Next, flex your feet by pulling your toes back towards your body, again holding for 20-30 seconds to stretch the backs of your ankles.',
				'Repeat these steps for several rounds, taking care not to overstretch or cause pain.',
			],
			de: [
				'Setze dich mit nach vorn gestreckten Beinen hin.',
				'Strecke die Füsse langsam nach vorn, Zehen so weit wie angenehm vom Körper weg.',
				'Halte die Position 20–30 Sekunden und spüre eine sanfte Dehnung in Sprunggelenken und Fussgewölben.',
				'Ziehe dann die Zehen zum Körper und halte erneut 20–30 Sekunden, um die Rückseite der Sprunggelenke zu dehnen.',
				'Wiederhole einige Male.',
			],
		},
	},
	'flutter-kicks': {
		overview: {
			en: 'Core exercise targeting the hip flexors and lower abs through rapid alternating leg kicks.',
			de: 'Bauchübung für die unteren Bauchmuskeln und Hüftbeuger, verbessert Rumpfstabilität.',
		},
		instructions: {
			en: [
				'Lie on your back with your legs straight and your hands beside or under your hips. Press your lower back into the floor.',
				'Lift both legs about 15 cm off the floor.',
				'Move your legs up and down past each other in small, quick kicks.',
				'Stop or raise your legs higher if your lower back lifts off the floor.',
			],
			de: [
				'Lege dich auf den Rücken, die Beine gestreckt, die Hände neben oder unter der Hüfte. Drücke den unteren Rücken in den Boden.',
				'Hebe beide Beine etwa 15 cm vom Boden.',
				'Bewege die Beine in kleinen, schnellen Schlägen gegengleich auf und ab.',
				'Höre auf oder hebe die Beine höher, wenn sich der untere Rücken vom Boden löst.',
			],
		},
	},
	'forearm-supination-articulations': {
		overview: {
			en: 'Turning the forearm until the palm faces up, with a light dumbbell. It strengthens the muscles that rotate the forearm.',
			de: 'Drehung des Unterarms, bis die Handfläche nach oben zeigt, mit einer leichten Kurzhantel. Kräftigt die Muskeln, die den Unterarm drehen.',
		},
		instructions: {
			en: [
				'Hold a light dumbbell upright, elbow bent to 90 degrees and close to your body, palm facing inwards.',
				'Turn your forearm slowly outwards until your palm faces up. Your elbow and upper arm stay still.',
				'Hold for a moment, then turn back slowly.',
				'Finish your reps, then switch arms.',
			],
			de: [
				'Halte eine leichte Kurzhantel senkrecht, der Ellbogen ist 90 Grad gebeugt und nah am Körper, die Handfläche zeigt nach innen.',
				'Drehe den Unterarm langsam nach aussen, bis die Handfläche nach oben zeigt. Ellbogen und Oberarm bleiben still.',
				'Halte einen Moment und drehe langsam zurück.',
				'Mache alle Wiederholungen und wechsle dann den Arm.',
			],
		},
	},
	'forward-flexion-neck-stretch': {
		overview: {
			en: 'Chin-to-chest stretch for the back of the neck. Good after long sitting.',
			de: 'Dehnung für den Nacken, das Kinn geht zur Brust. Gut nach langem Sitzen.',
		},
		instructions: {
			en: [
				'Sit or stand upright with your shoulders relaxed.',
				'Lower your chin slowly towards your chest until you feel a gentle stretch at the back of your neck. Your back stays upright.',
				'Hold for 20–30 seconds and breathe calmly.',
				'Raise your head slowly. Repeat 3–5 times.',
			],
			de: [
				'Sitze oder stehe aufrecht, die Schultern sind locker.',
				'Senke das Kinn langsam Richtung Brust, bis du eine sanfte Dehnung im Nacken spürst. Der Rücken bleibt aufrecht.',
				'Halte 20–30 Sekunden und atme ruhig.',
				'Hebe den Kopf langsam wieder. Wiederhole 3–5 Mal.',
			],
		},
	},
	'front-and-back-neck-stretch': {
		overview: {
			en: 'Neck stretch alternating between forward flexion and extension to improve cervical mobility.',
			de: 'Nackendehnung nach vorn und hinten zur Linderung von Steifheit und Verbesserung der Haltung.',
		},
		instructions: {
			en: [
				'Sit or stand upright with your shoulders relaxed.',
				'Tilt your head back gently and look at the ceiling. Hold for 5–10 seconds. Come back up if you feel dizzy.',
				'Return to the middle, then lower your chin towards your chest. Hold for 15–30 seconds.',
				'Return to the middle and repeat 2–4 times.',
			],
			de: [
				'Sitze oder stehe aufrecht, die Schultern sind locker.',
				'Neige den Kopf sanft nach hinten und schaue zur Decke. Halte 5–10 Sekunden. Komm zurück, wenn dir schwindlig wird.',
				'Kehre zur Mitte zurück und senke dann das Kinn zur Brust. Halte 15–30 Sekunden.',
				'Kehre zur Mitte zurück und wiederhole 2–4 Mal.',
			],
		},
	},
	'front-plank-toe-tap': {
		overview: {
			en: 'Plank variation with alternating toe taps to challenge core stability and coordination.',
			de: 'Stütz auf gestreckten Armen, bei dem abwechselnd ein Fuss zur Seite tippt. Der Rumpf hält den Körper ruhig.',
		},
		instructions: {
			en: [
				'Start in a high plank, hands under your shoulders, arms straight, body in a straight line.',
				'Lift your right foot and tap the floor out to the side with your toes. Your hips stay still.',
				'Bring it back and repeat with your left foot.',
				'Keep alternating.',
			],
			de: [
				'Beginne im hohen Stütz, die Hände unter den Schultern, die Arme gestreckt, der Körper in einer geraden Linie.',
				'Hebe den rechten Fuss und tippe mit den Zehen seitlich auf den Boden. Die Hüfte bleibt ruhig.',
				'Setze ihn zurück und wiederhole mit dem linken Fuss.',
				'Wechsle weiter ab.',
			],
		},
	},
	'front-plank-with-leg-lift': {
		overview: {
			en: 'Core stability exercise combining a plank with leg lifts to strengthen abs, lower back, and glutes.',
			de: 'Plank mit Beinheben für Rumpfstabilität, Balance und Kräftigung von Rücken und Gesäss.',
		},
		instructions: {
			en: [
				'Start in a forearm plank, elbows under your shoulders, body in a straight line.',
				'Lift one straight leg to about hip height. Your hips don\'t drop or turn.',
				'Hold for a few seconds and lower it slowly.',
				'Switch legs with every rep.',
			],
			de: [
				'Beginne im Unterarmstütz, die Ellbogen unter den Schultern, der Körper in einer geraden Linie.',
				'Hebe ein gestrecktes Bein etwa auf Hüfthöhe. Die Hüfte sinkt und dreht sich nicht.',
				'Halte einige Sekunden und senke es langsam ab.',
				'Wechsle das Bein bei jeder Wiederholung.',
			],
		},
	},
	'front-toe-touching': {
		overview: {
			en: 'Standing forward bend towards the toes. It stretches the hamstrings, calves and lower back.',
			de: 'Vorbeuge im Stehen zu den Zehen. Dehnt hintere Oberschenkel, Waden und unteren Rücken.',
		},
		instructions: {
			en: [
				'Stand with your feet hip-width apart, knees straight but not locked.',
				'Bend forward slowly from your hips and reach for your toes, as far as is comfortable.',
				'Hold for a few seconds. You feel the stretch in the back of your thighs.',
				'Come up slowly and repeat.',
			],
			de: [
				'Stelle dich hüftbreit hin, die Knie gestreckt, aber nicht durchgedrückt.',
				'Beuge dich langsam aus der Hüfte nach vorn und greife Richtung Zehen, so weit es angenehm ist.',
				'Halte einige Sekunden. Du spürst die Dehnung an der Rückseite der Oberschenkel.',
				'Richte dich langsam auf und wiederhole.',
			],
		},
	},
	'hammer-curl-cable': {
		overview: {
			en: 'Cable curl with a neutral grip targeting the brachioradialis and forearms for grip and arm strength.',
			de: 'Curl am tiefen Kabelzug mit Seil, die Handflächen zeigen zueinander. Trainiert Unterarme und Bizeps.',
		},
		instructions: {
			en: [
				'Attach a rope to a low cable pulley. Grip both ends with your palms facing each other and take a step back.',
				'Curl the rope towards your shoulders, thumbs up. Your elbows stay at your sides.',
				'Hold briefly, then lower slowly until your arms are straight.',
			],
			de: [
				'Befestige ein Seil am tiefen Kabelzug. Greife beide Enden, die Handflächen zueinander, und gehe einen Schritt zurück.',
				'Hebe das Seil zu den Schultern, die Daumen zeigen nach oben. Die Ellbogen bleiben an den Seiten.',
				'Halte kurz und senke es dann langsam ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'handstand-push-up': {
		overview: {
			en: 'Overhead press with your whole body weight in a handstand. It trains shoulders and triceps and is for advanced athletes only.',
			de: 'Überkopfdrücken mit dem ganzen Körpergewicht im Handstand. Trainiert Schultern und Trizeps und ist nur für Fortgeschrittene.',
		},
		instructions: {
			en: [
				'Place your hands shoulder-width apart and kick up into a handstand. Start against a wall; freestanding is harder.',
				'Tighten your core and glutes so that your body stays in one line.',
				'Bend your elbows and lower your head slowly until it lightly touches the floor.',
				'Push back up until your arms are straight.',
			],
			de: [
				'Setze die Hände schulterbreit auf und schwinge dich in den Handstand. Beginne an einer Wand; frei ist es schwerer.',
				'Spanne Rumpf und Gesäss an, damit der Körper eine Linie bleibt.',
				'Beuge die Ellbogen und senke den Kopf langsam, bis er den Boden leicht berührt.',
				'Drücke dich hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'incline-push-up': {
		overview: {
			en: 'Push-up variation with hands elevated on a bench for reduced difficulty while building chest strength.',
			de: 'Liegestütz-Variante an erhöhter Fläche, ideal für Einsteiger zum Aufbau von Oberkörperkraft.',
		},
		instructions: {
			en: [
				'Place your hands on the edge of a bench, slightly wider than your shoulders. Step back until your body forms a straight line.',
				'Lower your chest to the bench.',
				'Push back up until your arms are straight. Your core stays tight.',
				'The higher the support, the easier it gets.',
			],
			de: [
				'Stütze die Hände etwas breiter als schulterbreit auf die Kante einer Bank. Gehe mit den Füssen zurück, bis der Körper eine gerade Linie bildet.',
				'Senke die Brust zur Bank.',
				'Drücke dich hoch, bis die Arme gestreckt sind. Der Rumpf bleibt angespannt.',
				'Je höher die Stütze, desto leichter wird es.',
			],
		},
	},
	'jump-split': {
		overview: {
			en: 'Jumping lunge with a leg switch in the air, building explosive leg power, balance and cardiovascular fitness.',
			de: 'Intensive Sprungübung mit Beinwechsel in der Luft für Beine, Gesäss und Rumpf, fördert Explosivkraft, Balance und Ausdauer.',
		},
		instructions: {
			en: [
				'Start in a lunge, one foot in front and one behind, with both knees bent to about 90 degrees and your back knee just above the floor.',
				'Jump up explosively, keeping your core engaged and your back straight.',
				'Switch legs in the air, so that the back leg comes to the front.',
				'Land softly on the balls of your feet, sink straight into the next lunge and repeat, switching legs with every jump.',
			],
			de: [
				'Beginne im Ausfallschritt, ein Fuss vorn, einer hinten, beide Knie etwa 90 Grad gebeugt, das hintere Knie knapp über dem Boden.',
				'Springe explosiv nach oben, Rumpf angespannt, Rücken gerade.',
				'Wechsle in der Luft die Beine, sodass das hintere Bein nach vorn kommt.',
				'Lande weich auf den Fussballen, gehe direkt in den nächsten Ausfallschritt und wiederhole mit Beinwechsel bei jedem Sprung.',
			],
		},
	},
	'jump-squat': {
		overview: {
			en: 'Explosive lower body exercise targeting quads and glutes while building power and cardiovascular fitness.',
			de: 'Explosive Sprungkniebeuge für Gesäss, Quadrizeps und Waden, verbessert Kraft und Ausdauer.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart.',
				'Squat down with a straight back, hips back.',
				'Jump up as high as you can.',
				'Land softly on the balls of your feet, knees bent, and go straight into the next squat.',
			],
			de: [
				'Stelle dich schulterbreit hin.',
				'Gehe mit geradem Rücken in die Hocke, das Gesäss schiebt nach hinten.',
				'Springe so hoch wie möglich.',
				'Lande weich auf den Fussballen mit gebeugten Knien und gehe direkt in die nächste Kniebeuge.',
			],
		},
	},
	'jumping-jack': {
		overview: {
			en: 'Full-body cardio exercise combining jumping and arm movements for coordination and endurance.',
			de: 'Ganzkörperübung, die Herz-Kreislauf-Fitness, Flexibilität und Koordination verbessert.',
		},
		instructions: {
			en: [
				'Stand with your feet together and your arms at your sides.',
				'Jump your feet apart and swing your arms out and up over your head.',
				'Jump back to the start straight away.',
				'Land softly with your knees slightly bent and keep a steady rhythm.',
			],
			de: [
				'Stelle die Füsse zusammen, die Arme hängen an den Seiten.',
				'Springe mit den Füssen auseinander und schwinge die Arme seitlich über den Kopf.',
				'Springe sofort in die Ausgangsposition zurück.',
				'Lande weich mit leicht gebeugten Knien und halte einen gleichmässigen Rhythmus.',
			],
		},
	},
	'jumping-pistol-squat': {
		overview: {
			en: 'Advanced plyometric single-leg squat combining strength, balance, and explosive power.',
			de: 'Fortgeschrittene einbeinige Sprungkniebeuge für Kraft, Balance und Explosivität.',
		},
		instructions: {
			en: [
				'Stand on one leg. Stretch the other leg and both arms out in front of you.',
				'Squat down on the standing leg as deep as you can with your heel on the floor.',
				'Jump up explosively.',
				'Land softly on the same leg and go straight into the next squat. Finish your reps, then switch legs.',
			],
			de: [
				'Stelle dich auf ein Bein. Strecke das andere Bein und beide Arme nach vorn.',
				'Gehe auf dem Standbein so tief in die Hocke, wie die Ferse am Boden bleibt.',
				'Springe explosiv hoch.',
				'Lande weich auf demselben Bein und gehe direkt in die nächste Kniebeuge. Mache alle Wiederholungen und wechsle dann das Bein.',
			],
		},
	},
	'kneeling-push-up-to-child-pose': {
		overview: {
			en: 'Push-up on the knees followed by child\'s pose. It trains chest and triceps and stretches the back in between.',
			de: 'Liegestütz auf den Knien, gefolgt von der Kindeshaltung. Trainiert Brust und Trizeps und dehnt dazwischen den Rücken.',
		},
		instructions: {
			en: [
				'Start on your knees and hands, hands slightly wider than your shoulders, body in a straight line from head to knees.',
				'Lower your chest to just above the floor and push back up.',
				'Push your hips back to your heels, lower your chest and stretch your arms out in front of you.',
				'Hold for a few seconds, then come forward into the next push-up.',
			],
			de: [
				'Stütze dich auf Knie und Hände, die Hände etwas breiter als schulterbreit, der Körper von Kopf bis Knie in einer Linie.',
				'Senke die Brust bis knapp über den Boden und drücke dich hoch.',
				'Schiebe die Hüfte nach hinten zu den Fersen, senke die Brust und strecke die Arme nach vorn aus.',
				'Halte einige Sekunden und komm dann nach vorn in den nächsten Liegestütz.',
			],
		},
	},
	'kneeling-rotational-push-up': {
		overview: {
			en: 'Push-up variation with rotation to engage the chest, shoulders, and obliques.',
			de: 'Liegestütz-Variante mit Rotation für Brust, Arme und Rumpfstabilität.',
		},
		instructions: {
			en: [
				'Start in a push-up position on your knees, hands slightly wider than your shoulders, body in a straight line from head to knees.',
				'Lower your chest to just above the floor and push back up.',
				'Turn your upper body to one side and stretch that arm up to the ceiling. Follow your hand with your eyes.',
				'Place your hand back down and do the next push-up, this time turning to the other side.',
			],
			de: [
				'Beginne im Liegestütz auf den Knien, die Hände etwas breiter als schulterbreit, der Körper von Kopf bis Knie in einer Linie.',
				'Senke die Brust bis knapp über den Boden und drücke dich hoch.',
				'Drehe den Oberkörper zu einer Seite und strecke diesen Arm zur Decke. Der Blick folgt der Hand.',
				'Setze die Hand wieder auf und drehe dich nach dem nächsten Liegestütz zur anderen Seite.',
			],
		},
	},
	'kneeling-toe-up-hamstring-stretch': {
		overview: {
			en: 'Hamstring stretch on one knee, with the front leg straight and the toes pulled up so that the calf is stretched too.',
			de: 'Dehnung der hinteren Oberschenkel auf einem Knie. Das vordere Bein ist gestreckt und die Zehen sind angezogen, sodass auch die Wade gedehnt wird.',
		},
		instructions: {
			en: [
				'Kneel on one knee with the other leg extended in front, toes pointing up.',
				'Keep your back straight and lean forward from the hips.',
				'You should feel a stretch along the back of your extended leg.',
				'Hold for 20–30 seconds, then switch sides.',
			],
			de: [
				'Knie auf einem Knie, das andere Bein nach vorn gestreckt, Zehen zeigen nach oben.',
				'Halte den Rücken gerade und lehne dich aus der Hüfte nach vorn.',
				'Du solltest eine Dehnung an der Rückseite des gestreckten Beins spüren.',
				'Halte 20–30 Sekunden, dann Seite wechseln.',
			],
		},
	},
	'l-pull-up': {
		overview: {
			en: 'Pull-up variation with legs held in an L-position to combine lat work with core engagement.',
			de: 'Anspruchsvoller Klimmzug mit L-Position, der Rücken, Arme, Schultern und Rumpf intensiv trainiert.',
		},
		instructions: {
			en: [
				'Hang from a pull-up bar with an overhand grip, hands slightly wider than your shoulders.',
				'Raise your straight legs until they are parallel to the floor, so that your body forms an L.',
				'Pull yourself up until your chin is above the bar. Your legs stay up.',
				'Lower yourself slowly. Bend your knees if you can\'t hold the L.',
			],
			de: [
				'Hänge dich im Obergriff an eine Klimmzugstange, die Hände etwas breiter als schulterbreit.',
				'Hebe die gestreckten Beine, bis sie parallel zum Boden sind und der Körper ein L bildet.',
				'Ziehe dich hoch, bis das Kinn über der Stange ist. Die Beine bleiben oben.',
				'Senke dich langsam ab. Beuge die Knie, wenn du das L nicht halten kannst.',
			],
		},
	},
	'l-sit-on-floor': {
		overview: {
			en: 'Advanced static hold: your hands carry your whole body while your straight legs float level. It trains abs and hip flexors.',
			de: 'Anspruchsvolle Halteübung: Die Hände tragen den ganzen Körper, die gestreckten Beine schweben waagrecht. Trainiert Bauch und Hüftbeuger.',
		},
		instructions: {
			en: [
				'Sit with your legs straight in front of you and your palms on the floor beside your hips.',
				'Push down until your arms are straight and your seat lifts off the floor. Push your shoulders down.',
				'Lift your straight legs until they are parallel to the floor.',
				'Hold as long as you can, then lower yourself slowly. Easier with bent knees.',
			],
			de: [
				'Setze dich mit gestreckten Beinen hin, die Handflächen neben der Hüfte auf dem Boden.',
				'Drücke dich hoch, bis die Arme gestreckt sind und das Gesäss den Boden verlässt. Schiebe die Schultern nach unten.',
				'Hebe die gestreckten Beine, bis sie parallel zum Boden sind.',
				'Halte so lange wie möglich und senke dich langsam ab. Mit gebeugten Knien ist es leichter.',
			],
		},
	},
	'left-hook-boxing': {
		overview: {
			en: 'Short, curved punch with the front hand. The power comes from turning foot, hip and trunk; it also trains chest and shoulders.',
			de: 'Kurzer, bogenförmiger Schlag mit der vorderen Hand. Die Kraft kommt aus der Drehung von Fuss, Hüfte und Rumpf; Brust und Schultern arbeiten mit.',
		},
		instructions: {
			en: [
				'Stand with your left foot in front and your fists at your face.',
				'Turn hips and trunk to the right and pivot on the ball of your left foot.',
				'Let your left arm follow in a flat arc, elbow bent to about 90 degrees and level with your fist.',
				'Bring your fist straight back to your face. Your right hand stays up the whole time.',
			],
			de: [
				'Stelle den linken Fuss nach vorn und halte die Fäuste am Gesicht.',
				'Drehe Hüfte und Rumpf nach rechts und drehe dich dabei auf dem linken Fussballen.',
				'Lass den linken Arm in einem flachen Bogen folgen, der Ellbogen ist etwa 90 Grad gebeugt und auf Höhe der Faust.',
				'Ziehe die Faust sofort zum Gesicht zurück. Die rechte Hand bleibt immer oben.',
			],
		},
	},
	'lever-seated-calf-raise': {
		overview: {
			en: 'Machine-based seated calf raise primarily targeting the soleus for lower leg strength.',
			de: 'Wadenheben im Sitzen an der Maschine. Mit gebeugten Knien arbeitet vor allem der Soleus, der tiefe Wadenmuskel.',
		},
		instructions: {
			en: [
				'Sit on the machine with the balls of your feet on the bar and the pad resting on your lower thighs. Release the weight.',
				'Lower your heels slowly until you feel a stretch in your calves.',
				'Push up onto your toes as high as possible and hold briefly.',
			],
			de: [
				'Setze dich an die Maschine, die Fussballen auf der Trittstange, das Polster liegt auf den unteren Oberschenkeln. Löse das Gewicht.',
				'Senke die Fersen langsam, bis du eine Dehnung in den Waden spürst.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
			],
		},
	},
	'lever-stepper': {
		overview: {
			en: 'Machine-based stepping exercise targeting glutes, quads, and hamstrings with cardiovascular benefits.',
			de: 'Stepper-Übung für den Unterkörper, verbessert Ausdauer und stärkt Gesäss und Oberschenkel.',
		},
		instructions: {
			en: [
				'Step onto the pedals with your whole feet and hold the handles lightly. Stay upright, don\'t lean on them.',
				'Push one pedal down while the other comes up.',
				'Keep alternating at a steady pace.',
				'Slow down gradually at the end.',
			],
			de: [
				'Steige mit den ganzen Füssen auf die Pedale und halte die Griffe leicht. Bleib aufrecht und stütze dich nicht ab.',
				'Drücke ein Pedal nach unten, während das andere hochkommt.',
				'Wechsle in gleichmässigem Tempo ab.',
				'Werde am Ende allmählich langsamer.',
			],
		},
	},
	'lying-leg-raise-and-hold': {
		overview: {
			en: 'Core exercise targeting the hip flexors and lower abs with an isometric leg hold.',
			de: 'Beinheben im Liegen mit Halteposition, stärkt Bauchmuskeln und Hüftbeuger.',
		},
		instructions: {
			en: [
				'Lie on your back with your legs straight and your arms at your sides. Press your lower back into the floor.',
				'Raise both straight legs until they point straight up.',
				'Hold for a few seconds.',
				'Lower them slowly without touching the floor, only as far as your lower back stays down.',
			],
			de: [
				'Lege dich auf den Rücken, die Beine gestreckt, die Arme neben dem Körper. Drücke den unteren Rücken in den Boden.',
				'Hebe beide Beine gestreckt, bis sie senkrecht nach oben zeigen.',
				'Halte einige Sekunden.',
				'Senke sie langsam, ohne den Boden zu berühren und nur so weit, wie der untere Rücken unten bleibt.',
			],
		},
	},
	'lying-lower-back-stretch': {
		overview: {
			en: 'Gentle stretch for the lower back to relieve tension and improve spinal mobility.',
			de: 'Dehnung im Liegen für den unteren Rücken, lindert Verspannungen und verbessert Flexibilität.',
		},
		instructions: {
			en: [
				'Lie on your back with both knees bent.',
				'Gently pull both knees towards your chest with your hands. For a gentler version, pull one knee at a time and leave the other leg flat on the floor.',
				'Hold the position for 20–30 seconds, breathing deeply.',
				'Release slowly and repeat.',
			],
			de: [
				'Lege dich auf den Rücken, beide Knie gebeugt.',
				'Ziehe beide Knie sanft mit den Händen zur Brust. Sanfter geht es mit einem Knie nach dem anderen, das andere Bein bleibt flach am Boden.',
				'Halte die Position 20–30 Sekunden und atme tief.',
				'Löse langsam und wiederhole.',
			],
		},
	},
	'lying-scissor-kick': {
		overview: {
			en: 'Core exercise on your back: the legs go down and up in turn while the abs keep the lower back on the floor.',
			de: 'Rumpfübung in Rückenlage: Die Beine senken und heben sich abwechselnd, der Bauch hält den unteren Rücken am Boden.',
		},
		instructions: {
			en: [
				'Lie on your back with your arms at your sides. Press your lower back into the floor.',
				'Raise both straight legs to about 45 degrees.',
				'Lower one leg slowly towards the floor while the other stays up.',
				'Bring it back up, then lower the other one. Go less deep if your lower back lifts.',
			],
			de: [
				'Lege dich auf den Rücken, die Arme neben dem Körper. Drücke den unteren Rücken in den Boden.',
				'Hebe beide Beine gestreckt auf etwa 45 Grad.',
				'Senke ein Bein langsam Richtung Boden, das andere bleibt oben.',
				'Hebe es wieder und senke dann das andere. Gehe weniger tief, wenn sich der untere Rücken löst.',
			],
		},
	},
	'neck-circle-stretch': {
		overview: {
			en: 'Circular neck stretch to improve range of motion and relieve stiffness in all directions.',
			de: 'Nackenkreisen zur Verbesserung der Flexibilität und Linderung von Nackenverspannungen.',
		},
		instructions: {
			en: [
				'Sit or stand upright with your shoulders relaxed.',
				'Lower your chin to your chest and roll your head slowly until your right ear is over your right shoulder. Hold for 5 seconds.',
				'Roll back over your chest to the left side and hold again.',
				'If it feels comfortable, go on into slow full circles, 3 in each direction. Stop if you feel dizzy or it hurts, and stay with half circles if you have neck problems.',
			],
			de: [
				'Sitze oder stehe aufrecht, die Schultern sind locker.',
				'Senke das Kinn zur Brust und rolle den Kopf langsam, bis das rechte Ohr über der rechten Schulter ist. Halte 5 Sekunden.',
				'Rolle über die Brust zur linken Seite und halte wieder.',
				'Wenn es sich gut anfühlt, mache langsame ganze Kreise, 3 in jede Richtung. Höre auf bei Schwindel oder Schmerzen und bleib bei Nackenproblemen bei halben Kreisen.',
			],
		},
	},
	'neck-side-stretch': {
		overview: {
			en: 'Gentle stretch for the neck muscles to relieve tension and improve lateral mobility.',
			de: 'Seitliche Nackendehnung zur Reduzierung von Verspannungen und Verbesserung der Beweglichkeit.',
		},
		instructions: {
			en: [
				'Sit or stand upright with relaxed shoulders.',
				'Slowly tilt your head to the right, bringing your ear towards your shoulder without lifting the shoulder, until you feel a gentle stretch on the left side of your neck.',
				'Hold for 15 to 30 seconds, breathing deeply.',
				'Slowly lift your head back to the center, then repeat on the other side. Do 3 to 5 rounds per side.',
			],
			de: [
				'Sitze oder stehe aufrecht, Schultern entspannt.',
				'Neige den Kopf langsam nach rechts, Ohr Richtung Schulter, ohne die Schulter hochzuziehen, bis du links eine sanfte Dehnung im Nacken spürst.',
				'Halte 15–30 Sekunden und atme tief.',
				'Bringe den Kopf langsam in die Mitte zurück und wiederhole auf der anderen Seite. 3–5 Runden pro Seite.',
			],
		},
	},
	'one-arm-reverse-wrist-curl': {
		overview: {
			en: 'Reverse wrist curl targeting the forearm extensors for balanced grip strength and wrist stability.',
			de: 'Kräftigung der Unterarme und Verbesserung der Griffkraft und Handgelenkstabilität.',
		},
		instructions: {
			en: [
				'Sit down and rest your forearm on your thigh, hand past your knee, palm down. Hold a light dumbbell.',
				'Let your hand drop slowly.',
				'Raise the back of your hand towards the ceiling as far as you can. Your forearm stays on your thigh.',
				'Hold briefly. Finish your reps, then switch arms.',
			],
			de: [
				'Setze dich hin und lege den Unterarm auf den Oberschenkel, die Hand ragt über das Knie, die Handfläche zeigt nach unten. Halte eine leichte Kurzhantel.',
				'Lass die Hand langsam sinken.',
				'Hebe den Handrücken so weit wie möglich Richtung Decke. Der Unterarm bleibt auf dem Oberschenkel.',
				'Halte kurz. Mache alle Wiederholungen und wechsle dann den Arm.',
			],
		},
	},
	'one-arm-wrist-curl': {
		overview: {
			en: 'Isolation exercise targeting the wrist flexors to improve grip strength and forearm stability.',
			de: 'Unterarmübung für Griffkraft und Handgelenkstabilität.',
		},
		instructions: {
			en: [
				'Sit down and rest your forearm on your thigh, hand past your knee, palm up. Hold a dumbbell.',
				'Let your hand drop slowly as far as it goes.',
				'Bend your wrist and curl the dumbbell up. Your forearm stays on your thigh.',
				'Finish your reps, then switch arms.',
			],
			de: [
				'Setze dich hin und lege den Unterarm auf den Oberschenkel, die Hand ragt über das Knie, die Handfläche zeigt nach oben. Halte eine Kurzhantel.',
				'Lass die Hand langsam so weit wie möglich sinken.',
				'Beuge das Handgelenk und hebe die Kurzhantel. Der Unterarm bleibt auf dem Oberschenkel.',
				'Mache alle Wiederholungen und wechsle dann den Arm.',
			],
		},
	},
	'one-leg-floor-calf-raise': {
		overview: {
			en: 'Single-leg calf raise on the floor to build calf strength and correct muscle imbalances.',
			de: 'Einbeiniges Wadenheben am Boden zur Kräftigung und Definition der Wadenmuskulatur.',
		},
		instructions: {
			en: [
				'Stand on one foot and lift the other behind you. Hold on to something if you lose your balance.',
				'Raise your heel slowly, as high as possible.',
				'Hold for a moment, then lower it slowly.',
				'Finish your reps, then switch feet.',
			],
			de: [
				'Stelle dich auf einen Fuss und hebe den anderen hinten an. Halte dich fest, wenn du das Gleichgewicht verlierst.',
				'Hebe die Ferse langsam so hoch wie möglich.',
				'Halte einen Moment und senke sie dann langsam ab.',
				'Mache alle Wiederholungen und wechsle dann den Fuss.',
			],
		},
	},
	'palms-in-incline-bench-press': {
		overview: {
			en: 'Incline press with two dumbbells, palms facing each other. It trains the upper chest, front shoulders and triceps and is often easier on the shoulders.',
			de: 'Schrägbankdrücken mit zwei Kurzhanteln, die Handflächen zeigen zueinander. Trainiert obere Brust, vordere Schultern und Trizeps und ist oft angenehmer für die Schultern.',
		},
		instructions: {
			en: [
				'Set the bench to 30–45 degrees. Sit down with a dumbbell on each thigh and lie back.',
				'Press the dumbbells up over your shoulders, palms facing each other.',
				'Lower them slowly, elbows close to your body, until they are beside your upper chest.',
				'Press them back up until your arms are almost straight.',
			],
			de: [
				'Stelle die Bank auf 30–45 Grad. Setze dich mit je einer Kurzhantel auf den Oberschenkeln hin und lehne dich zurück.',
				'Drücke die Kurzhanteln über die Schultern hoch, die Handflächen zeigen zueinander.',
				'Senke sie langsam, die Ellbogen nah am Körper, bis sie neben der oberen Brust sind.',
				'Drücke sie wieder hoch, bis die Arme fast gestreckt sind.',
			],
		},
	},
	'peroneals-stretch': {
		overview: {
			en: 'Stretch targeting the peroneal muscles on the outer lower leg to improve ankle stability and flexibility.',
			de: 'Dehnung der Peronealmuskulatur an der Aussenseite des Unterschenkels für Flexibilität und Balance.',
		},
		instructions: {
			en: [
				'Sit down and rest one ankle on your other knee.',
				'Hold your foot with both hands. Point it down and draw it towards you, so that the sole turns up.',
				'Hold for 20–30 seconds. You feel the stretch on the outside of your lower leg.',
				'Switch legs.',
			],
			de: [
				'Setze dich hin und lege einen Knöchel auf das andere Knie.',
				'Halte den Fuss mit beiden Händen. Strecke ihn und ziehe ihn zu dir, sodass die Fusssohle nach oben dreht.',
				'Halte 20–30 Sekunden. Du spürst die Dehnung an der Aussenseite des Unterschenkels.',
				'Wechsle das Bein.',
			],
		},
	},
	'pike-push-up': {
		overview: {
			en: 'Push-up variation in a pike position to emphasize shoulder and upper chest development.',
			de: 'Liegestütz-Variante in Pike-Position, die gezielt die Schultern und obere Brust trainiert.',
		},
		instructions: {
			en: [
				'Start in a push-up position. Walk your feet towards your hands and push your hips up until your body forms an upside-down V.',
				'Bend your elbows and lower your head between your hands until it almost touches the floor. Your hips stay high.',
				'Push back up until your arms are straight.',
			],
			de: [
				'Beginne in der Liegestützposition. Gehe mit den Füssen Richtung Hände und schiebe die Hüfte hoch, bis der Körper ein umgekehrtes V bildet.',
				'Beuge die Ellbogen und senke den Kopf zwischen die Hände, bis er fast den Boden berührt. Die Hüfte bleibt oben.',
				'Drücke dich hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'pike-to-cobra-push-up': {
		overview: {
			en: 'Flowing push-up from the pike down between the hands and up into the cobra. It trains chest, shoulders and triceps and keeps the hips and back mobile.',
			de: 'Fliessender Liegestütz aus der Pike-Position zwischen den Händen hindurch in die Kobra. Trainiert Brust, Schultern und Trizeps und hält Hüfte und Rücken beweglich.',
		},
		instructions: {
			en: [
				'Start in the pike: hands and feet on the floor, hips high, body like an upside-down V.',
				'Bend your elbows and glide your chest down and forward, just above the floor between your hands.',
				'Straighten your arms and lift your chest into the cobra, hips low.',
				'Push your hips back up into the pike and repeat.',
			],
			de: [
				'Beginne in der Pike-Position: Hände und Füsse am Boden, die Hüfte hoch, der Körper wie ein umgekehrtes V.',
				'Beuge die Ellbogen und gleite mit der Brust nach unten und vorn, knapp über dem Boden zwischen den Händen hindurch.',
				'Strecke die Arme und hebe die Brust in die Kobra, die Hüfte bleibt tief.',
				'Schiebe die Hüfte wieder hoch in die Pike-Position und wiederhole.',
			],
		},
	},
	'push-up-on-forearms': {
		overview: {
			en: 'Push-up from the forearms to straight arms that mainly trains the triceps. Chest and front shoulders assist, and the core keeps the body straight.',
			de: 'Liegestütz von den Unterarmen auf gestreckte Arme, der vor allem den Trizeps trainiert. Brust und vordere Schultern helfen mit, der Rumpf hält den Körper gerade.',
		},
		instructions: {
			en: [
				'Start in a high plank: arms straight, hands shoulder-width apart and slightly in front of the shoulders, body in one line from head to heels.',
				'Bend both elbows at the same time and lower yourself with control until your forearms rest on the floor. Your hands stay where they are.',
				'Press through your palms and straighten both arms together until you are back in the high plank.',
				'Keep your core and glutes tight throughout, so that your hips neither sag nor rise.',
			],
			de: [
				'Beginne im hohen Stütz: Arme gestreckt, Hände schulterbreit und etwas vor den Schultern, Körper von Kopf bis Fersen in einer Linie.',
				'Beuge beide Ellbogen gleichzeitig und senke dich kontrolliert ab, bis die Unterarme auf dem Boden liegen. Die Hände bleiben, wo sie sind.',
				'Drücke dich über die Handflächen hoch und strecke beide Arme gleichzeitig, bis du wieder im hohen Stütz bist.',
				'Halte Rumpf und Gesäss die ganze Zeit angespannt, damit die Hüfte weder durchhängt noch nach oben ausweicht.',
			],
		},
	},
	'quick-feet': {
		overview: {
			en: 'Agility drill using rapid foot movements to build lower body speed and cardiovascular endurance.',
			de: 'Schnelligkeitsübung, die Agilität, Koordination und Herz-Kreislauf-Fitness verbessert.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart, knees bent, upper body leaning slightly forward, weight on the balls of your feet.',
				'Run on the spot with tiny steps as fast as you can. Your feet leave the floor by only a few centimetres.',
				'Let your arms swing with the movement.',
				'Go for 15–30 seconds, then rest and repeat.',
			],
			de: [
				'Stelle dich schulterbreit hin, die Knie gebeugt, der Oberkörper leicht nach vorn geneigt, das Gewicht auf den Fussballen.',
				'Laufe auf der Stelle mit winzigen Schritten so schnell wie möglich. Die Füsse heben nur wenige Zentimeter ab.',
				'Lass die Arme mitschwingen.',
				'Halte 15–30 Sekunden durch, mache eine Pause und wiederhole.',
			],
		},
	},
	'reverse-lunge': {
		overview: {
			en: 'Lower body exercise targeting quads, glutes, and hamstrings while improving balance and coordination.',
			de: 'Ausfallschritt rückwärts für Quadrizeps, Gesäss und hintere Oberschenkel, verbessert Balance.',
		},
		instructions: {
			en: [
				'Stand upright with your feet hip-width apart.',
				'Take a step back with your right foot and lower your body until your left thigh is parallel to the floor and your right knee hovers just above it.',
				'Keep your chest up and your left knee above your left ankle.',
				'Push through your front foot and return to the starting position.',
				'Repeat with your left leg stepping back and keep alternating.',
			],
			de: [
				'Stehe aufrecht, Füsse hüftbreit.',
				'Mache mit dem rechten Fuss einen Schritt nach hinten und senke den Körper, bis der linke Oberschenkel parallel zum Boden ist und das rechte Knie knapp darüber schwebt.',
				'Halte die Brust oben und das linke Knie über dem linken Knöchel.',
				'Drücke dich mit dem vorderen Fuss ab und kehre in die Ausgangsposition zurück.',
				'Wiederhole mit dem linken Bein nach hinten und wechsle weiter ab.',
			],
		},
	},
	'right-cross-boxing': {
		overview: {
			en: 'Straight punch with the back hand. The power comes from leg, hip and trunk; shoulder, chest and triceps deliver it.',
			de: 'Gerader Schlag mit der hinteren Hand. Die Kraft kommt aus Bein, Hüfte und Rumpf; Schulter, Brust und Trizeps bringen sie ins Ziel.',
		},
		instructions: {
			en: [
				'Stand with your left foot in front and your fists at your chin.',
				'Push off your back foot, pivot on its ball and turn your right hip and shoulder forward.',
				'Punch straight ahead with your right arm. Your palm faces the floor at the end, your thumb points inwards and your wrist is straight.',
				'Pull your fist straight back to your chin. Your left hand stays up the whole time.',
			],
			de: [
				'Stelle den linken Fuss nach vorn und halte die Fäuste am Kinn.',
				'Stosse dich mit dem hinteren Fuss ab, drehe dich auf dem Ballen und bringe rechte Hüfte und Schulter nach vorn.',
				'Schlage mit dem rechten Arm gerade nach vorn. Am Ende zeigt die Handfläche zum Boden, der Daumen nach innen, das Handgelenk ist gerade.',
				'Ziehe die Faust gerade zum Kinn zurück. Die linke Hand bleibt immer oben.',
			],
		},
	},
	'right-hook-boxing': {
		overview: {
			en: 'Curved punch with the back hand. The power comes from turning foot, hip and trunk; it also trains chest and shoulders.',
			de: 'Bogenförmiger Schlag mit der hinteren Hand. Die Kraft kommt aus der Drehung von Fuss, Hüfte und Rumpf; Brust und Schultern arbeiten mit.',
		},
		instructions: {
			en: [
				'Stand with your left foot in front and keep your fists up near your face for protection.',
				'Rotate your hips and torso to the left while pivoting on the ball of your back foot. This gives your punch power.',
				'Swing your right fist in a hooking motion towards your target, keeping your elbow bent at a 90-degree angle and your palm facing down.',
				'After the punch, quickly pull your right fist back to its original position near your face for protection.',
			],
			de: [
				'Stelle den linken Fuss nach vorn und halte die Fäuste oben nah am Gesicht zur Deckung.',
				'Drehe Hüfte und Oberkörper nach links und schwenke auf dem Ballen des hinteren Fusses – das gibt dem Schlag Kraft.',
				'Schwinge den rechten Arm in einem horizontalen Bogen, Ellbogen im 90-Grad-Winkel, Handfläche nach unten.',
				'Ziehe den Arm nach dem Schlag sofort in die Ausgangsposition zurück.',
			],
		},
	},
	'rotating-neck-stretch': {
		overview: {
			en: 'Rotational neck stretch to improve cervical mobility and relieve tension in all directions.',
			de: 'Rotations-Nackendehnung zur Verbesserung der Beweglichkeit und Linderung von Steifheit.',
		},
		instructions: {
			en: [
				'Sit or stand upright with your shoulders relaxed.',
				'Turn your head slowly to the right until you feel a gentle stretch. Hold for 15–30 seconds, then do the left side.',
				'Tilt your right ear towards your right shoulder without lifting the shoulder. Hold for 15–30 seconds, then do the left side.',
				'Return to the middle slowly each time. Nothing should hurt.',
			],
			de: [
				'Sitze oder stehe aufrecht, die Schultern sind locker.',
				'Drehe den Kopf langsam nach rechts, bis du eine sanfte Dehnung spürst. Halte 15–30 Sekunden, dann nach links.',
				'Neige das rechte Ohr zur rechten Schulter, ohne die Schulter hochzuziehen. Halte 15–30 Sekunden, dann nach links.',
				'Kehre jedes Mal langsam zur Mitte zurück. Nichts sollte schmerzen.',
			],
		},
	},
	'run-on-treadmill': {
		overview: {
			en: 'Cardio exercise on a treadmill for cardiovascular health, endurance, and lower body conditioning.',
			de: 'Vielseitiges Laufband-Training für Herz-Kreislauf-Fitness, Ausdauer und Muskelkraft.',
		},
		instructions: {
			en: [
				'Stand on the side rails, clip on the safety key and start the belt slowly. Step on when you\'re ready.',
				'Increase the speed gradually to a comfortable running pace.',
				'Run upright in the middle of the belt with your eyes ahead. Let your arms swing; don\'t hold the handrails.',
				'Slow down gradually and step off only when the belt has stopped.',
			],
			de: [
				'Stehe auf den Seitenleisten, klemme den Sicherheitsschlüssel an und starte das Band langsam. Steige auf, wenn du bereit bist.',
				'Steigere das Tempo allmählich auf ein angenehmes Lauftempo.',
				'Laufe aufrecht in der Mitte des Bandes, den Blick nach vorn. Lass die Arme mitschwingen und halte dich nicht fest.',
				'Werde allmählich langsamer und steige erst ab, wenn das Band steht.',
			],
		},
	},
	'seated-calf-raise-barbell': {
		overview: {
			en: 'Seated calf raise with a barbell on the thighs. With bent knees the soleus, the deeper calf muscle, does most of the work.',
			de: 'Wadenheben im Sitzen mit einer Langhantel auf den Oberschenkeln. Mit gebeugten Knien arbeitet vor allem der Soleus, der tiefe Wadenmuskel.',
		},
		instructions: {
			en: [
				'Sit at the end of a bench with the balls of your feet on a block or weight plate. Place the barbell on your thighs just above your knees; use a pad or towel.',
				'Hold the bar and lower your heels slowly until you feel a stretch in your calves.',
				'Push up onto your toes as high as possible and hold briefly.',
			],
			de: [
				'Setze dich ans Ende einer Bank, die Fussballen auf einem Block oder einer Hantelscheibe. Lege die Langhantel knapp über den Knien auf die Oberschenkel, am besten mit Polster oder Handtuch.',
				'Halte die Stange und senke die Fersen langsam, bis du eine Dehnung in den Waden spürst.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
			],
		},
	},
	'seated-flexion-extension-neck': {
		overview: {
			en: 'Seated neck exercise combining flexion and extension to relieve stiffness and improve cervical mobility.',
			de: 'Sitzende Nackenbeugung und -streckung zur Verbesserung der Flexibilität und Reduzierung von Verspannungen.',
		},
		instructions: {
			en: [
				'Slowly lower your chin towards your chest to create a flexion in the neck, hold for a few seconds.',
				'Gradually lift your head back up to the starting position, then gently tilt your head backwards to create an extension in the neck, hold for a few seconds.',
				'Return to the starting position and repeat the exercise for the recommended number of repetitions.',
				'Remember to keep the movements slow and controlled, and avoid any sudden jerks or twists to prevent injury.',
			],
			de: [
				'Senke das Kinn langsam zur Brust (Beugung), halte einige Sekunden.',
				'Hebe den Kopf zurück in die Ausgangsposition und neige ihn dann sanft nach hinten (Streckung), halte einige Sekunden.',
				'Kehre in die Mitte zurück und wiederhole.',
				'Bewege dich langsam und kontrolliert, um Verspannungen zu vermeiden.',
			],
		},
	},
	'seated-shoulder-flexor-stretch': {
		overview: {
			en: 'Stretch for the back of the shoulder, with one arm pulled across the chest.',
			de: 'Dehnung für die Rückseite der Schulter, ein Arm wird quer vor die Brust gezogen.',
		},
		instructions: {
			en: [
				'Sit upright with your shoulders relaxed. Stretch your right arm out in front of you at shoulder height.',
				'Hold your right upper arm with your left hand, not the elbow, and pull it gently across your chest until you feel a stretch at the back of your shoulder.',
				'Hold for 20–30 seconds and breathe calmly.',
				'Switch arms.',
			],
			de: [
				'Sitze aufrecht, die Schultern sind locker. Strecke den rechten Arm auf Schulterhöhe nach vorn.',
				'Fasse mit der linken Hand den rechten Oberarm, nicht den Ellbogen, und ziehe ihn sanft vor die Brust, bis du eine Dehnung hinten in der Schulter spürst.',
				'Halte 20–30 Sekunden und atme ruhig.',
				'Wechsle den Arm.',
			],
		},
	},
	'seated-shoulder-flexor-stretch-bent-knee': {
		overview: {
			en: 'Stretch for the front of the shoulders and the biceps, sitting with the hands on the floor behind you.',
			de: 'Dehnung für die vordere Schulter und den Bizeps, im Sitzen mit den Händen hinter dem Körper.',
		},
		instructions: {
			en: [
				'Sit on the floor with knees bent and feet flat.',
				'Place your hands behind you, fingers pointing away.',
				'Slowly slide your hips forward until you feel a stretch in the front of your shoulders.',
				'Hold for 20–30 seconds.',
			],
			de: [
				'Setze dich auf den Boden, die Knie gebeugt, die Füsse flach.',
				'Stütze die Hände hinter dir auf, die Finger zeigen vom Körper weg, die Arme sind gestreckt.',
				'Schiebe die Hüfte langsam nach vorn, bis du eine Dehnung vorn in den Schultern spürst.',
				'Halte 20–30 Sekunden.',
			],
		},
	},
	'seated-single-leg-hamstring-stretch': {
		overview: {
			en: 'Seated hamstring stretch isolating one leg at a time for improved posterior chain flexibility.',
			de: 'Sitzende einbeinige Dehnung für die hintere Oberschenkelmuskulatur zur Verbesserung der Flexibilität.',
		},
		instructions: {
			en: [
				'Sit on the floor with one leg straight, toes up. Place the sole of the other foot against your inner thigh.',
				'Bend forward from your hips with a flat back and slide your hands towards your foot until you feel a stretch in the back of your thigh.',
				'Hold for 20–30 seconds without bouncing.',
				'Switch legs and repeat.',
			],
			de: [
				'Setze dich auf den Boden, ein Bein gestreckt, die Zehen nach oben. Lege die Sohle des anderen Fusses an die Innenseite des Oberschenkels.',
				'Beuge dich mit flachem Rücken aus der Hüfte nach vorn und schiebe die Hände Richtung Fuss, bis du eine Dehnung hinten im Oberschenkel spürst.',
				'Halte 20–30 Sekunden, ohne zu wippen.',
				'Wechsle das Bein und wiederhole.',
			],
		},
	},
	'seated-straight-leg-calf-stretch': {
		overview: {
			en: 'Seated calf stretch with straight legs to target the gastrocnemius and improve flexibility.',
			de: 'Sitzende Wadendehnung mit gestreckten Beinen, verbessert Unterschenkelflexibilität.',
		},
		instructions: {
			en: [
				'Sit upright on the floor with both legs straight.',
				'Hold your toes, or loop a towel or band around the balls of your feet, and draw your toes towards you until you feel a stretch in your calves.',
				'Hold for 20–30 seconds. Your knees stay straight.',
				'Release and repeat 2–4 times.',
			],
			de: [
				'Setze dich aufrecht mit gestreckten Beinen auf den Boden.',
				'Greife die Zehen oder lege ein Handtuch oder Band um die Fussballen und ziehe die Zehen zu dir, bis du eine Dehnung in den Waden spürst.',
				'Halte 20–30 Sekunden. Die Knie bleiben gestreckt.',
				'Löse die Dehnung und wiederhole 2–4 Mal.',
			],
		},
	},
	'shoulder-stretch-behind-back': {
		overview: {
			en: 'Stretch with the hands meeting behind the back, one from above and one from below. It stretches the triceps of the upper arm and the front shoulder of the lower one.',
			de: 'Dehnung, bei der sich die Hände hinter dem Rücken treffen, eine von oben, eine von unten. Dehnt den Trizeps des oberen und die vordere Schulter des unteren Arms.',
		},
		instructions: {
			en: [
				'Stand upright. Bring one hand over your shoulder and down your back.',
				'Bring the other hand up your back from below.',
				'Try to hook your fingers together. If they don\'t meet, hold a towel between your hands.',
				'Hold for 20–30 seconds, then switch sides.',
			],
			de: [
				'Stehe aufrecht. Führe eine Hand über die Schulter den Rücken hinunter.',
				'Führe die andere Hand von unten den Rücken hinauf.',
				'Versuche, die Finger einzuhaken. Wenn sie sich nicht treffen, halte ein Handtuch dazwischen.',
				'Halte 20–30 Sekunden und wechsle dann die Seite.',
			],
		},
	},
	'shoulder-tap-push-up': {
		overview: {
			en: 'Push-up variation adding shoulder taps to build core stability, balance, and upper body strength.',
			de: 'Dynamischer Liegestütz mit Schultertippen, trainiert Brust, Arme und Rumpfstabilität.',
		},
		instructions: {
			en: [
				'Start in a push-up position, hands slightly wider than your shoulders, feet about hip-width apart.',
				'Do one push-up.',
				'At the top, tap your left shoulder with your right hand. Your hips stay level.',
				'Place it back, do the next push-up and tap with the other hand.',
			],
			de: [
				'Beginne in der Liegestützposition, die Hände etwas breiter als schulterbreit, die Füsse etwa hüftbreit.',
				'Mache einen Liegestütz.',
				'Tippe oben mit der rechten Hand auf die linke Schulter. Die Hüfte bleibt gerade.',
				'Setze sie zurück, mache den nächsten Liegestütz und tippe mit der anderen Hand.',
			],
		},
	},
	'side-lunge': {
		overview: {
			en: 'Lower body exercise targeting quads, glutes, and hip muscles while improving lateral mobility and balance.',
			de: 'Seitlicher Ausfallschritt für Quadrizeps, hintere Oberschenkel, Gesäss und Hüfte, verbessert seitliche Beweglichkeit.',
		},
		instructions: {
			en: [
				'Stand upright. Take a big step to the right with your right foot; your left foot stays in place.',
				'Push your hips back and bend your right knee. Your left leg stays straight, your right knee above your right foot.',
				'Push off your right foot and return to the start.',
				'Repeat on the left side and keep alternating.',
			],
			de: [
				'Stelle dich aufrecht hin. Mache mit dem rechten Fuss einen grossen Schritt nach rechts, der linke bleibt stehen.',
				'Schiebe die Hüfte nach hinten und beuge das rechte Knie. Das linke Bein bleibt gestreckt, das rechte Knie über dem rechten Fuss.',
				'Drücke dich mit dem rechten Fuss ab und kehre in die Ausgangsposition zurück.',
				'Wiederhole auf der linken Seite und wechsle weiter ab.',
			],
		},
	},
	'side-lunge-stretch': {
		overview: {
			en: 'Standing stretch for the inner thigh of the straight leg.',
			de: 'Dehnung im Stehen für die Innenseite des gestreckten Beins.',
		},
		instructions: {
			en: [
				'Stand with feet wide apart.',
				'Shift your weight to one side, bending that knee while keeping the other leg straight.',
				'Keep your back straight and chest up.',
				'Hold for 20–30 seconds, then switch sides.',
			],
			de: [
				'Stelle die Füsse weit auseinander.',
				'Verlagere das Gewicht auf eine Seite und beuge dieses Knie, das andere Bein bleibt gestreckt und der Fuss flach am Boden.',
				'Halte den Rücken gerade und die Brust oben.',
				'Halte 20–30 Sekunden und wechsle dann die Seite.',
			],
		},
	},
	'side-push-neck-stretch': {
		overview: {
			en: 'Neck stretch applying gentle lateral pressure to target the levator scapulae and upper traps.',
			de: 'Seitliche Nackendehnung mit sanftem Druck zur Linderung von Verspannungen und Verbesserung der Haltung.',
		},
		instructions: {
			en: [
				'Sit or stand with a straight spine.',
				'Place your right hand on the left side of your head.',
				'Gently pull your head towards your right shoulder until you feel a stretch on the left side of your neck.',
				'Hold for 20–30 seconds, then repeat on the other side.',
			],
			de: [
				'Sitze oder stehe aufrecht.',
				'Lege die rechte Hand auf die linke Kopfseite.',
				'Ziehe den Kopf sanft zur rechten Schulter, bis du eine Dehnung auf der linken Nackenseite spürst.',
				'Halte 20–30 Sekunden, dann wiederhole auf der anderen Seite.',
			],
		},
	},
	'side-toe-touching': {
		overview: {
			en: 'Side bend with straight legs and a wide stance, hand to foot. It stretches the hamstrings, the inner thighs and the side of the trunk.',
			de: 'Seitbeuge mit gestreckten Beinen im breiten Stand, die Hand geht zum Fuss. Dehnt hintere Oberschenkel, Innenseiten der Oberschenkel und die Rumpfseite.',
		},
		instructions: {
			en: [
				'Stand with your feet wide apart, legs straight, arms out to the sides.',
				'Tilt your upper body to the right and bring your right hand towards your right foot. Your left arm points up.',
				'Go only as far as you can without rounding your back. Your shin is fine too.',
				'Come back up slowly and repeat to the left.',
			],
			de: [
				'Stelle die Füsse weit auseinander, die Beine gestreckt, die Arme zur Seite.',
				'Neige den Oberkörper nach rechts und führe die rechte Hand zum rechten Fuss. Der linke Arm zeigt nach oben.',
				'Gehe nur so weit, wie der Rücken gerade bleibt. Das Schienbein reicht auch.',
				'Richte dich langsam auf und wiederhole nach links.',
			],
		},
	},
	'side-wrist-pull-stretch': {
		overview: {
			en: 'Wrist and forearm stretch using the opposite hand to improve extensor flexibility.',
			de: 'Dehnung für Handgelenk und Unterarm zur Verbesserung der Flexibilität und Vorbeugung von Überlastung.',
		},
		instructions: {
			en: [
				'Stretch your right arm out in front of you, elbow straight, palm facing down.',
				'With your left hand, push the back of your right hand down so that your fingers point to the floor, and draw them gently towards you.',
				'Hold for 15–30 seconds. You feel the stretch on the top of your forearm.',
				'Switch arms and repeat.',
			],
			de: [
				'Strecke den rechten Arm nach vorn, der Ellbogen ist gestreckt, die Handfläche zeigt nach unten.',
				'Drücke mit der linken Hand den Handrücken nach unten, sodass die Finger zum Boden zeigen, und ziehe sie sanft zu dir.',
				'Halte 15–30 Sekunden. Du spürst die Dehnung oben am Unterarm.',
				'Wechsle den Arm und wiederhole.',
			],
		},
	},
	'single-leg-deadlift-arm-extended': {
		overview: {
			en: 'Unilateral balance exercise targeting the glutes, hamstrings, and core with full body extension.',
			de: 'Einbeiniges Kreuzheben mit gestrecktem Arm für Rumpf, Gesäss und Balance.',
		},
		instructions: {
			en: [
				'Shift your weight onto your right foot, then slowly lift your left leg behind you while extending your right arm in front of you, keeping both parallel to the floor.',
				'Keep your back straight and your right knee slightly bent, as you hinge at the hips to lower your torso towards the ground, maintaining balance.',
				'Pause for a moment when your body forms a T shape, then slowly return to the starting position, keeping your movements controlled and your core engaged.',
				'Repeat the exercise for the desired number of repetitions, then switch to the other leg and arm and perform the same steps.',
			],
			de: [
				'Verlagere das Gewicht auf den rechten Fuss, das Knie leicht gebeugt.',
				'Beuge dich mit geradem Rücken aus der Hüfte nach vorn. Hebe dabei das linke Bein nach hinten und strecke den rechten Arm nach vorn, bis beide parallel zum Boden sind.',
				'Halte kurz in der T-Form und komm dann langsam und kontrolliert zurück.',
				'Mache alle Wiederholungen und wechsle dann die Seite.',
			],
		},
	},
	'single-leg-squat': {
		overview: {
			en: 'Advanced unilateral leg exercise targeting quads and glutes while developing balance and coordination.',
			de: 'Anspruchsvolle einbeinige Kniebeuge für Unterkörperkraft, Balance und Stabilität.',
		},
		instructions: {
			en: [
				'Stand on one leg. Stretch the other leg and both arms out in front of you.',
				'Bend your standing leg and sit back and down, as deep as you can with your heel on the floor. Your knee points in the direction of your toes.',
				'Push through your heel to stand back up.',
				'Finish your reps, then switch legs.',
			],
			de: [
				'Stelle dich auf ein Bein. Strecke das andere Bein und beide Arme nach vorn.',
				'Beuge das Standbein und setze dich nach hinten unten, so tief, wie die Ferse am Boden bleibt. Das Knie zeigt in Richtung der Zehen.',
				'Drücke dich durch die Ferse wieder hoch.',
				'Mache alle Wiederholungen und wechsle dann das Bein.',
			],
		},
	},
	'single-leg-squat-with-support': {
		overview: {
			en: 'Assisted single-leg squat using a support for balance while targeting the quads and glutes.',
			de: 'Einbeinige Kniebeuge mit Stütze für Beinkraft und Balance – gut für Einsteiger.',
		},
		instructions: {
			en: [
				'Stand next to a post or doorframe and hold on with one hand. Shift your weight onto one leg and stretch the other forward.',
				'Bend your standing leg slowly and go down as far as you stay in control. Your heel stays on the floor and your knee points in the direction of your toes.',
				'Push through your heel to stand back up. Pull with your hand only as much as you need.',
				'Finish your reps, then switch legs.',
			],
			de: [
				'Stelle dich neben einen Pfosten oder Türrahmen und halte dich mit einer Hand fest. Verlagere das Gewicht auf ein Bein und strecke das andere nach vorn.',
				'Beuge das Standbein langsam und gehe so tief, wie du die Bewegung kontrollierst. Die Ferse bleibt am Boden, das Knie zeigt in Richtung der Zehen.',
				'Drücke dich durch die Ferse wieder hoch. Ziehe mit der Hand nur so viel wie nötig.',
				'Mache alle Wiederholungen und wechsle dann das Bein.',
			],
		},
	},
	'sissy-squat': {
		overview: {
			en: 'Squat for the quads only: the knees go far forward and the body leans back in one line. Start shallow if your knees are sensitive.',
			de: 'Kniebeuge nur für den Quadrizeps: Die Knie gehen weit nach vorn, der Körper lehnt sich in einer Linie zurück. Beginne mit wenig Tiefe, wenn die Knie empfindlich sind.',
		},
		instructions: {
			en: [
				'Stand with your feet hip-width apart and hold on to a post with one hand. Squeeze your glutes.',
				'Lift your heels, push your knees forward and lean back. Your body stays in one line from knees to head; don\'t bend at the hips.',
				'Go down only as far as your knees feel comfortable.',
				'Push through the balls of your feet and straighten your knees to come back up.',
			],
			de: [
				'Stelle dich hüftbreit hin und halte dich mit einer Hand an einem Pfosten fest. Spanne das Gesäss an.',
				'Hebe die Fersen, schiebe die Knie nach vorn und lehne dich zurück. Der Körper bleibt von den Knien bis zum Kopf in einer Linie; knicke nicht in der Hüfte ein.',
				'Gehe nur so tief, wie es sich für die Knie gut anfühlt.',
				'Drücke dich über die Fussballen hoch und strecke die Knie.',
			],
		},
	},
	'wall-sit': {
		overview: {
			en: 'Isometric wall squat targeting the quads, glutes, and core for lower body endurance.',
			de: 'Isometrische Übung an der Wand für Quadrizeps, Gesäss und Waden, trainiert Beinkraft und Ausdauer.',
		},
		instructions: {
			en: [
				'Stand with your back flat against a wall and your feet shoulder-width apart, about two feet from the wall.',
				'Slowly slide your back down the wall, bending your knees until your thighs are parallel to the floor and your knees are at a 90-degree angle.',
				'Keep your back pressed firmly against the wall, your core engaged, and your weight in your heels.',
				'Hold this position for the desired duration, then slowly slide back up the wall to standing.',
			],
			de: [
				'Stelle dich mit dem Rücken flach an eine Wand, Füsse schulterbreit, etwa 60 cm von der Wand entfernt.',
				'Rutsche langsam an der Wand nach unten, beuge die Knie, bis die Oberschenkel parallel zum Boden sind und die Knie 90 Grad bilden.',
				'Drücke den Rücken fest an die Wand, Rumpf angespannt, Gewicht in den Fersen.',
				'Halte die Position für die gewünschte Dauer und rutsche dann langsam wieder hoch.',
			],
		},
	},
	'sliding-floor-bridge-curl-towel': {
		overview: {
			en: 'Leg curl without a machine: on a smooth floor your heels slide away on a towel and back. It trains the hamstrings, and the glutes hold the hips up.',
			de: 'Beinbeugen ohne Maschine: Auf glattem Boden gleiten die Fersen auf einem Handtuch weg und zurück. Trainiert die hinteren Oberschenkel, das Gesäss hält die Hüfte oben.',
		},
		instructions: {
			en: [
				'Lie on your back on a smooth floor, knees bent, heels on a towel, arms at your sides.',
				'Lift your hips until shoulders, hips and knees form a straight line.',
				'Slide your heels away slowly until your legs are almost straight. Your hips stay up.',
				'Pull your heels back, then lower your hips and repeat.',
			],
			de: [
				'Lege dich auf glattem Boden auf den Rücken, die Knie gebeugt, die Fersen auf einem Handtuch, die Arme neben dem Körper.',
				'Hebe die Hüfte, bis Schultern, Hüfte und Knie eine gerade Linie bilden.',
				'Schiebe die Fersen langsam weg, bis die Beine fast gestreckt sind. Die Hüfte bleibt oben.',
				'Ziehe die Fersen zurück, senke dann die Hüfte und wiederhole.',
			],
		},
	},
	'split-squat': {
		overview: {
			en: 'Single-leg squat in a staggered stance for the quads and glutes that also trains balance.',
			de: 'Einbeinbetonte Kniebeuge in Schrittstellung für Quadrizeps und Gesäss, schult zugleich das Gleichgewicht.',
		},
		instructions: {
			en: [
				'Stand in a staggered stance, one foot well in front of the other. Put your hands on your hips or hold them out for balance.',
				'Keep your upper body straight and lower yourself until your front knee is at about 90 degrees and your back knee is just above the floor.',
				'Keep your front heel flat on the floor and your knee above your ankle.',
				'Press through your front heel to come back up. Finish your reps, then switch legs.',
			],
			de: [
				'Stelle dich in Schrittstellung, ein Fuss deutlich vor dem anderen. Hände an der Hüfte oder zur Balance ausgestreckt.',
				'Halte den Oberkörper aufrecht und senke dich, bis das vordere Knie etwa 90 Grad gebeugt ist und das hintere knapp über dem Boden schwebt.',
				'Die vordere Ferse bleibt am Boden, das Knie über dem Knöchel.',
				'Drücke dich über die vordere Ferse zurück nach oben. Nach allen Wiederholungen die Beine wechseln.',
			],
		},
	},
	'squat': {
		overview: {
			en: 'Fundamental compound exercise targeting quads, glutes, and hamstrings for overall lower body strength.',
			de: 'Grundlegende Unterkörperübung für Quadrizeps, hintere Oberschenkel und Gesäss, verbessert Kraft und Mobilität.',
		},
		instructions: {
			en: [
				'Stand with your feet about shoulder-width apart, toes turned out slightly, arms stretched forward for balance.',
				'Bend your hips and knees as if sitting down on a chair. Keep your chest up and your knees in the direction of your toes.',
				'Go down until your thighs are parallel to the floor or lower. Your heels stay on the floor.',
				'Push through your whole foot to stand back up.',
			],
			de: [
				'Stelle dich etwa schulterbreit hin, die Zehen zeigen leicht nach aussen, die Arme sind zum Ausgleich nach vorn gestreckt.',
				'Beuge Hüfte und Knie, als würdest du dich auf einen Stuhl setzen. Die Brust bleibt oben, die Knie zeigen in Richtung der Zehen.',
				'Gehe so tief, bis die Oberschenkel parallel zum Boden sind oder tiefer. Die Fersen bleiben am Boden.',
				'Drücke dich mit dem ganzen Fuss wieder hoch.',
			],
		},
	},
	'squat-thrust': {
		overview: {
			en: 'Burpee without push-up and jump: squat, feet back, feet in, stand up. It trains legs and trunk and raises the heart rate.',
			de: 'Burpee ohne Liegestütz und Sprung: Hocke, Füsse nach hinten, Füsse nach vorn, aufstehen. Trainiert Beine und Rumpf und treibt den Puls hoch.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart. Squat down and place your hands on the floor in front of your feet.',
				'Jump your feet back until your body is in a straight line. Don\'t let your hips sag.',
				'Jump your feet back to your hands.',
				'Stand up straight and repeat.',
			],
			de: [
				'Stelle dich schulterbreit hin. Gehe in die Hocke und setze die Hände vor den Füssen auf den Boden.',
				'Springe mit den Füssen nach hinten, bis der Körper eine gerade Linie bildet. Die Hüfte hängt nicht durch.',
				'Springe mit den Füssen zurück zu den Händen.',
				'Stehe ganz auf und wiederhole.',
			],
		},
	},
	'stair-up': {
		overview: {
			en: 'Functional cardio exercise using stairs to build leg strength, endurance, and cardiovascular fitness.',
			de: 'Treppensteigen zur Verbesserung der Herz-Kreislauf-Fitness, Beinkraft und Balance.',
		},
		instructions: {
			en: [
				'Place your whole right foot on the first step and push yourself up.',
				'Place your left foot on the next step and keep climbing, one foot per step.',
				'Stay upright and use the handrail if you need it.',
				'At the top, walk down slowly and repeat.',
			],
			de: [
				'Setze den rechten Fuss ganz auf die erste Stufe und drücke dich hoch.',
				'Setze den linken Fuss auf die nächste Stufe und steige so weiter, ein Fuss pro Stufe.',
				'Bleib aufrecht und halte dich bei Bedarf am Geländer fest.',
				'Gehe oben langsam wieder hinunter und wiederhole.',
			],
		},
	},
	'standing-arms-flinging': {
		overview: {
			en: 'Warm-up for the shoulders: both straight arms swing up over the head and back past the body.',
			de: 'Aufwärmübung für die Schultern: Beide gestreckten Arme schwingen über den Kopf und am Körper vorbei nach hinten.',
		},
		instructions: {
			en: [
				'Stand upright with your feet hip-width apart, arms straight at your sides.',
				'Swing both arms forward and up over your head.',
				'Let them swing down past your sides and a little behind your body.',
				'Keep a loose, steady rhythm. Start small and don\'t arch your back.',
			],
			de: [
				'Stelle dich hüftbreit und aufrecht hin, die Arme gestreckt an den Seiten.',
				'Schwinge beide Arme nach vorn und hoch über den Kopf.',
				'Lass sie an den Seiten vorbei und etwas hinter den Körper schwingen.',
				'Halte einen lockeren, gleichmässigen Rhythmus. Beginne klein und geh nicht ins Hohlkreuz.',
			],
		},
	},
	'step-up-on-chair': {
		overview: {
			en: 'Step-up exercise using a chair to target quads, glutes, and improve single-leg stability.',
			de: 'Step-Up auf den Stuhl für Quadrizeps, Gesäss und Balance – kein Gerät nötig.',
		},
		instructions: {
			en: [
				'Place a sturdy chair against a wall so that it can\'t slide. Stand in front of it with your feet hip-width apart.',
				'Place your whole right foot on the chair, push yourself up with it and bring your left foot up beside it.',
				'Step back down with your left foot first, lowering yourself slowly with your right leg, then bring your right foot down.',
				'Repeat, starting with the other leg each time.',
			],
			de: [
				'Stelle einen stabilen Stuhl an eine Wand, damit er nicht wegrutscht. Stelle dich hüftbreit davor.',
				'Setze den ganzen rechten Fuss auf den Stuhl, drücke dich damit hoch und bringe den linken Fuss nach.',
				'Steige zuerst mit dem linken Fuss wieder ab und bremse dabei mit dem rechten Bein, dann folgt der rechte Fuss.',
				'Wiederhole und beginne jedes Mal mit dem anderen Bein.',
			],
		},
	},
	'sumo-squat': {
		overview: {
			en: 'Wide-stance squat variation targeting the quads, glutes, and inner thighs.',
			de: 'Breite Kniebeuge für Gesäss, Quadrizeps und innere Oberschenkel, verbessert Flexibilität und Balance.',
		},
		instructions: {
			en: [
				'Stand with your feet much wider than your shoulders, toes turned out about 45 degrees.',
				'Lower your body straight down between your legs, chest up, knees in the direction of your toes.',
				'Go down until your thighs are parallel to the floor or as far as your heels stay down.',
				'Push through your whole foot and squeeze your glutes at the top.',
			],
			de: [
				'Stelle die Füsse deutlich breiter als schulterbreit auf, die Zehen zeigen etwa 45 Grad nach aussen.',
				'Senke den Körper gerade zwischen den Beinen ab, die Brust oben, die Knie in Richtung der Zehen.',
				'Gehe so tief, bis die Oberschenkel parallel zum Boden sind oder so weit, wie die Fersen am Boden bleiben.',
				'Drücke dich mit dem ganzen Fuss hoch und spanne oben das Gesäss an.',
			],
		},
	},
	'superman-row-towel': {
		overview: {
			en: 'Prone bodyweight row using a towel to target the lats, glutes, and erector spinae.',
			de: 'Ruderübung in Superman-Position mit Handtuch für Rücken, Schultern und Rumpf.',
		},
		instructions: {
			en: [
				'Lie face down with your arms stretched out in front, a towel held taut between your hands.',
				'Lift your arms, chest and legs a little off the floor. Look at the floor so that your neck stays long.',
				'Pull the taut towel to your chest and squeeze your shoulder blades together.',
				'Stretch your arms out again and repeat. Lower everything if your lower back hurts.',
			],
			de: [
				'Lege dich auf den Bauch, die Arme nach vorn gestreckt, ein Handtuch straff zwischen den Händen.',
				'Hebe Arme, Brust und Beine ein wenig vom Boden. Schaue zum Boden, damit der Nacken lang bleibt.',
				'Ziehe das straffe Handtuch zur Brust und drücke die Schulterblätter zusammen.',
				'Strecke die Arme wieder und wiederhole. Lege alles ab, wenn der untere Rücken schmerzt.',
			],
		},
	},
	'supination-bar-suspension-stretch': {
		overview: {
			en: 'Stretch for lats and biceps: you hold a fixed bar underhand and lean back with straight arms.',
			de: 'Dehnung für Latissimus und Bizeps: Du hältst eine feste Stange im Untergriff und lehnst dich mit gestreckten Armen zurück.',
		},
		instructions: {
			en: [
				'Stand in front of a fixed bar at about chest height. Grip it at shoulder width with your palms facing up.',
				'Lean back slowly until your arms are straight. Your feet stay flat and your body straight.',
				'Hold for 20–30 seconds and breathe calmly. You feel the stretch in the sides of your back and your upper arms.',
				'Pull yourself back up to standing before you let go.',
			],
			de: [
				'Stelle dich vor eine feste Stange etwa auf Brusthöhe. Greife sie schulterbreit, die Handflächen zeigen nach oben.',
				'Lehne dich langsam zurück, bis die Arme gestreckt sind. Die Füsse bleiben flach am Boden, der Körper gerade.',
				'Halte 20–30 Sekunden und atme ruhig. Du spürst die Dehnung seitlich am Rücken und in den Oberarmen.',
				'Ziehe dich zurück in den Stand, bevor du loslässt.',
			],
		},
	},
	'suspended-row': {
		overview: {
			en: 'Bodyweight row using suspension straps to target the upper back, rear delts, and biceps.',
			de: 'Rudern am Schlingentrainer für Rücken, Arme und Rumpf, fördert Oberkörperkraft und Haltung.',
		},
		instructions: {
			en: [
				'Stand facing the straps, grab the handles and lean back until your body is at a slight angle, keeping your feet shoulder-width apart.',
				'Keeping your body straight and your core engaged, pull your chest up to the handles by bending your elbows and squeezing your shoulder blades together.',
				'Pause at the top of the movement, then slowly lower your body back to the starting position, extending your arms fully.',
				'Repeat this movement for the desired number of repetitions, maintaining control and proper form throughout each rep.',
			],
			de: [
				'Stehe den Schlingen gegenüber, greife die Griffe und lehne dich zurück, Füsse schulterbreit, Körper leicht schräg.',
				'Ziehe die Brust zu den Griffen, Körper bleibt gerade, Rumpf angespannt.',
				'Halte oben kurz und drücke die Schulterblätter zusammen.',
				'Senke den Körper kontrolliert zurück und wiederhole.',
			],
		},
	},
	'thoracic-bridge': {
		overview: {
			en: 'Mobility exercise targeting the thoracic spine, shoulders, and hips to improve rotation and flexibility.',
			de: 'Mobilitätsübung für Brustwirbelsäule, Schultern und Hüfte, verbessert Beweglichkeit und Haltung.',
		},
		instructions: {
			en: [
				'Sit on the floor with your knees bent, feet flat and hands behind you.',
				'Press one hand and both feet into the floor, squeeze your glutes and lift your hips as high as you can.',
				'Turn your chest towards the supporting arm and reach your free arm over your head towards the floor. Look at that hand.',
				'Lower your hips, turn back and repeat on the other side. The movement comes from your upper back, not your lower back.',
			],
			de: [
				'Setze dich auf den Boden, die Knie gebeugt, die Füsse flach, die Hände hinter dem Körper.',
				'Drücke eine Hand und beide Füsse in den Boden, spanne das Gesäss an und hebe die Hüfte so hoch wie möglich.',
				'Drehe die Brust zum Stützarm und führe den freien Arm über den Kopf Richtung Boden. Schaue dieser Hand nach.',
				'Senke die Hüfte, drehe dich zurück und wiederhole auf der anderen Seite. Die Bewegung kommt aus dem oberen Rücken, nicht aus dem unteren.',
			],
		},
	},
	'triceps-dips-floor': {
		overview: {
			en: 'Triceps dip without equipment: hands and feet on the floor, hips lifted.',
			de: 'Trizeps-Dips ohne Gerät: Hände und Füsse stehen am Boden, die Hüfte ist angehoben.',
		},
		instructions: {
			en: [
				'Sit with your knees bent and your feet flat. Place your hands behind your hips, fingers pointing towards your feet.',
				'Straighten your arms and lift your hips off the floor.',
				'Bend your elbows straight back and lower yourself until your seat almost touches the floor.',
				'Push back up until your arms are straight.',
			],
			de: [
				'Setze dich mit gebeugten Knien hin, die Füsse flach. Stütze die Hände hinter der Hüfte auf, die Finger zeigen zu den Füssen.',
				'Strecke die Arme und hebe die Hüfte vom Boden.',
				'Beuge die Ellbogen gerade nach hinten und senke dich, bis das Gesäss fast den Boden berührt.',
				'Drücke dich hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'triceps-press': {
		overview: {
			en: 'Bodyweight triceps exercise with the hands on a bench or bar. The further back your feet, the harder it gets.',
			de: 'Trizepsübung mit Eigengewicht und den Händen auf einer Bank oder Stange. Je weiter hinten die Füsse, desto schwerer.',
		},
		instructions: {
			en: [
				'Place your hands shoulder-width apart on the edge of a bench or on a low bar. Walk your feet back until your body forms a straight line.',
				'Bend only your elbows and lower your head towards or just below your hands. Keep your elbows pointing forward.',
				'Straighten your arms to push yourself back up, keeping your body in one line.',
				'Make it easier with a higher support or your knees on the floor.',
			],
			de: [
				'Stütze die Hände schulterbreit auf die Kante einer Bank oder auf eine niedrige Stange. Gehe mit den Füssen zurück, bis der Körper eine gerade Linie bildet.',
				'Beuge nur die Ellbogen und senke den Kopf zu den Händen oder knapp darunter. Die Ellbogen zeigen nach vorn.',
				'Strecke die Arme und drücke dich zurück nach oben, der Körper bleibt in einer Linie.',
				'Leichter geht es mit einer höheren Stütze oder den Knien am Boden.',
			],
		},
	},
	'v-up': {
		overview: {
			en: 'Core exercise combining a sit-up with leg raise to target the abs and hip flexors simultaneously.',
			de: 'Bauchübung, die Rumpfmuskulatur, Balance und Flexibilität trainiert.',
		},
		instructions: {
			en: [
				'Lie on your back with your legs straight and your arms stretched out over your head.',
				'Lift your legs and upper body at the same time and reach for your toes, so that your body forms a V.',
				'Hold briefly, then lower both slowly. Your arms and legs stop just above the floor.',
				'Easier: bend your knees on the way up.',
			],
			de: [
				'Lege dich auf den Rücken, die Beine gestreckt, die Arme über dem Kopf ausgestreckt.',
				'Hebe Beine und Oberkörper gleichzeitig und greife Richtung Zehen, sodass der Körper ein V bildet.',
				'Halte kurz und senke beides langsam ab. Arme und Beine stoppen knapp über dem Boden.',
				'Leichter: Beuge die Knie beim Hochkommen.',
			],
		},
	},
	'walking-high-knees-lunge': {
		overview: {
			en: 'Walking lunge with a high knee before each step. It trains quads and glutes, warms up the hips and challenges your balance.',
			de: 'Gehender Ausfallschritt mit hohem Knie vor jedem Schritt. Trainiert Quadrizeps und Gesäss, wärmt die Hüfte auf und fordert das Gleichgewicht.',
		},
		instructions: {
			en: [
				'Stand upright. Pull your right knee up to hip height, your left arm swings forward.',
				'Take a long step forward and lower yourself until both knees are bent to about 90 degrees.',
				'Push off your front foot and pull your left knee up as you stand.',
				'Step straight into the next lunge and keep walking.',
			],
			de: [
				'Stehe aufrecht. Ziehe das rechte Knie auf Hüfthöhe, der linke Arm schwingt nach vorn.',
				'Mache einen langen Schritt nach vorn und senke dich, bis beide Knie etwa 90 Grad gebeugt sind.',
				'Drücke dich mit dem vorderen Fuss ab und ziehe beim Aufstehen das linke Knie hoch.',
				'Gehe direkt in den nächsten Ausfallschritt und so weiter vorwärts.',
			],
		},
	},
	'walking-lunge': {
		overview: {
			en: 'Dynamic lunge performed while walking to target quads, glutes, and hamstrings with added balance demand.',
			de: 'Gehender Ausfallschritt für Gesäss, Quadrizeps und hintere Oberschenkel, verbessert Balance und Kraft.',
		},
		instructions: {
			en: [
				'Take a step forward with your right foot, lowering your body into a lunge position. Your right knee should be directly above your right ankle and your left knee should be hovering just above the ground.',
				'Push off with your right foot, bringing your left foot forward to step into the next lunge. This completes one rep.',
				'Repeat this motion, alternating legs as you move forward across the room.',
				'Remember to keep your upper body straight and your core engaged throughout the exercise.',
			],
			de: [
				'Mache einen Schritt nach vorn mit dem rechten Fuss und senke den Körper in einen Ausfallschritt. Rechtes Knie über dem Knöchel, linkes Knie schwebt über dem Boden.',
				'Drücke dich mit dem rechten Fuss ab und mache sofort den nächsten Schritt mit dem linken Fuss.',
				'Fahre vorwärts gehend fort und wechsle die Beine ab.',
				'Halte den Oberkörper aufrecht und den Rumpf angespannt.',
			],
		},
	},
	'walking-on-incline-treadmill': {
		overview: {
			en: 'Incline treadmill walking for increased calorie burn, leg strengthening, and cardiovascular endurance.',
			de: 'Gehen auf dem Laufband mit Steigung für erhöhte Kalorienverbrennung und Beinkraft.',
		},
		instructions: {
			en: [
				'Start walking slowly with the belt level and warm up for a few minutes.',
				'Raise the incline step by step. Start with 1–2%; 5–7% is already demanding. Choose a pace you can hold.',
				'Walk upright with your eyes ahead and swing your arms. If you have to hold the handrails, lower the speed or the incline.',
				'At the end, reduce incline and speed gradually before you step off.',
			],
			de: [
				'Gehe zuerst langsam auf dem flachen Band und wärme dich einige Minuten auf.',
				'Erhöhe die Steigung schrittweise. Beginne mit 1–2 %; 5–7 % sind schon anstrengend. Wähle ein Tempo, das du halten kannst.',
				'Gehe aufrecht, den Blick nach vorn, und schwinge die Arme mit. Wenn du dich festhalten musst, senke Tempo oder Steigung.',
				'Senke am Ende Steigung und Tempo allmählich, bevor du absteigst.',
			],
		},
	},
	'walking-on-treadmill': {
		overview: {
			en: 'Low-impact treadmill cardio for cardiovascular health and endurance at a controlled pace.',
			de: 'Gelenkschonendes Gehen auf dem Laufband zur Verbesserung der Herz-Kreislauf-Fitness.',
		},
		instructions: {
			en: [
				'Start the belt slowly and increase the speed to a comfortable walking pace.',
				'Walk upright in the middle of the belt with your eyes ahead. Let your arms swing; use the handrails only for balance.',
				'Slow down gradually at the end and step off only when the belt has stopped.',
			],
			de: [
				'Starte das Band langsam und steigere das Tempo auf ein angenehmes Gehtempo.',
				'Gehe aufrecht in der Mitte des Bandes, den Blick nach vorn. Lass die Arme mitschwingen und nutze die Handläufe nur fürs Gleichgewicht.',
				'Werde am Ende allmählich langsamer und steige erst ab, wenn das Band steht.',
			],
		},
	},
	'wide-grip-pull-up': {
		overview: {
			en: 'Upper back exercise using a wide overhand grip to emphasize lat width and pulling strength.',
			de: 'Klimmzug im weiten Griff für den Latissimus, verbessert Oberkörperkraft und Rückendefinition.',
		},
		instructions: {
			en: [
				'Hang from a pull-up bar with an overhand grip, hands about one and a half times as wide as your shoulders.',
				'Pull your shoulder blades down and back and brace your core.',
				'Pull yourself up without swinging until your chin is above the bar.',
				'Lower yourself slowly until your arms are straight.',
			],
			de: [
				'Hänge dich im Obergriff an eine Klimmzugstange, die Hände etwa anderthalbmal so breit wie die Schultern.',
				'Ziehe die Schulterblätter nach hinten unten und spanne den Rumpf an.',
				'Ziehe dich ohne Schwung hoch, bis das Kinn über der Stange ist.',
				'Senke dich langsam ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'wide-hand-push-up': {
		overview: {
			en: 'Push-up with the hands clearly wider than the shoulders. The triceps helps less than with a narrow hand position.',
			de: 'Liegestütz mit deutlich breiter als schulterbreit aufgesetzten Händen. Der Trizeps hilft weniger mit als bei enger Handstellung.',
		},
		instructions: {
			en: [
				'Start in a push-up position, hands clearly wider than your shoulders, body in a straight line from head to heels.',
				'Lower yourself with your elbows pointing out until your chest is just above the floor.',
				'Push back up until your arms are almost straight. If your shoulders hurt, bring your hands closer together.',
			],
			de: [
				'Beginne in der Liegestützposition, die Hände deutlich breiter als schulterbreit, der Körper von Kopf bis Fersen in einer Linie.',
				'Senke dich mit den Ellbogen nach aussen, bis die Brust knapp über dem Boden ist.',
				'Drücke dich hoch, bis die Arme fast gestreckt sind. Wenn die Schultern schmerzen, setze die Hände enger.',
			],
		},
	},
	'wrist-circles': {
		overview: {
			en: 'Wrist mobility exercise using circular motions to improve flexibility and prevent strain.',
			de: 'Handgelenkkreisen zur Verbesserung der Flexibilität und Vorbeugung von Handgelenkverletzungen.',
		},
		instructions: {
			en: [
				'Make a fist with both hands, keeping your thumbs wrapped around your fingers.',
				'Begin to slowly rotate your wrists in a circular motion, moving in a clockwise direction.',
				'Continue this motion for about 30 seconds, then switch and rotate your wrists in a counter-clockwise direction for another 30 seconds.',
				'Repeat this exercise for a few rounds, taking care to keep your movements smooth and controlled to avoid strain.',
			],
			de: [
				'Mache eine Faust mit beiden Händen, Daumen um die Finger geschlossen.',
				'Beginne die Handgelenke langsam im Uhrzeigersinn zu kreisen.',
				'Führe die Bewegung etwa 30 Sekunden fort und wechsle dann die Richtung.',
				'Wiederhole für die gewünschte Anzahl Sätze.',
			],
		},
	},
	'wrist-extension-articulations': {
		overview: {
			en: 'Lifting the back of the hand with a light weight. It strengthens the wrist extensors on the top of the forearm.',
			de: 'Heben des Handrückens mit einem leichten Gewicht. Kräftigt die Handgelenkstrecker oben am Unterarm.',
		},
		instructions: {
			en: [
				'Hold a light dumbbell, palm down. Bend your elbow to 90 degrees or rest your forearm on a table, hand over the edge.',
				'Raise the back of your hand slowly. Your forearm doesn\'t move.',
				'Hold for a few seconds, then lower it slowly.',
				'Finish your reps, then switch hands.',
			],
			de: [
				'Halte eine leichte Kurzhantel, die Handfläche zeigt nach unten. Beuge den Ellbogen auf 90 Grad oder lege den Unterarm auf einen Tisch, die Hand ragt über die Kante.',
				'Hebe langsam den Handrücken. Der Unterarm bewegt sich nicht.',
				'Halte einige Sekunden und senke ihn dann langsam ab.',
				'Mache alle Wiederholungen und wechsle dann die Hand.',
			],
		},
	},
	'wrist-flexion-articulations': {
		overview: {
			en: 'Bending the wrist upwards with a light weight. It strengthens the wrist flexors on the inside of the forearm.',
			de: 'Beugen des Handgelenks nach oben mit einem leichten Gewicht. Kräftigt die Handgelenkbeuger an der Innenseite des Unterarms.',
		},
		instructions: {
			en: [
				'Hold a light dumbbell, palm up. Bend your elbow to 90 degrees or rest your forearm on a table, hand over the edge.',
				'Bend your wrist slowly upwards. Your forearm doesn\'t move.',
				'Hold for a few seconds, then lower it slowly.',
				'Finish your reps, then switch hands.',
			],
			de: [
				'Halte eine leichte Kurzhantel, die Handfläche zeigt nach oben. Beuge den Ellbogen auf 90 Grad oder lege den Unterarm auf einen Tisch, die Hand ragt über die Kante.',
				'Beuge das Handgelenk langsam nach oben. Der Unterarm bewegt sich nicht.',
				'Halte einige Sekunden und senke es dann langsam ab.',
				'Mache alle Wiederholungen und wechsle dann die Hand.',
			],
		},
	},
	'incline-bench-press-barbell': {
		overview: {
			en: 'Barbell press on an incline bench targeting the upper chest, front deltoids, and triceps.',
			de: 'Langhantel-Schrägbankdrücken für die obere Brust, vordere Schultern und Trizeps.',
		},
		instructions: {
			en: [
				'Set the bench to a 30-45 degree incline.',
				'Lie back and grip the barbell slightly wider than shoulder width.',
				'Lower the bar to the upper chest.',
				'Press back up to full extension.',
			],
			de: [
				'Stelle die Bank auf 30–45 Grad Neigung.',
				'Lehne dich zurück und greife die Langhantel etwas breiter als schulterbreit.',
				'Senke die Stange zur oberen Brust.',
				'Drücke sie hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'decline-bench-press-barbell': {
		overview: {
			en: 'Barbell press on a decline bench emphasizing the lower chest, triceps, and front deltoids.',
			de: 'Langhantel-Negativbankdrücken mit Fokus auf die untere Brust, Trizeps und vordere Schultern.',
		},
		instructions: {
			en: [
				'Set the bench to a decline angle and secure your legs.',
				'Grip the barbell slightly wider than shoulder width.',
				'Lower the bar to the lower chest.',
				'Press back up to full extension.',
			],
			de: [
				'Stelle die Bank auf eine negative Neigung und sichere die Beine.',
				'Greife die Langhantel etwas breiter als schulterbreit.',
				'Senke die Stange zur unteren Brust.',
				'Drücke sie hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'bench-press-close-grip-barbell': {
		overview: {
			en: 'Barbell bench press with narrow grip to shift emphasis from the chest to the triceps.',
			de: 'Bankdrücken mit engem Griff, das den Fokus von der Brust auf den Trizeps verlagert.',
		},
		instructions: {
			en: [
				'Lie flat on the bench and grip the barbell with hands shoulder-width apart or slightly narrower.',
				'Lower the bar to the lower chest, keeping elbows close to the body.',
				'Press the bar back up to full extension.',
			],
			de: [
				'Lege dich flach auf die Bank und greife die Langhantel schulterbreit oder etwas enger.',
				'Senke die Stange zur unteren Brust, die Ellbogen bleiben nah am Körper.',
				'Drücke sie hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'bench-press-dumbbell': {
		overview: {
			en: 'Dumbbell press on a flat bench targeting the chest, front deltoids, and triceps with independent arm movement.',
			de: 'Kurzhantel-Bankdrücken für Brust, vordere Schultern und Trizeps mit unabhängiger Armbewegung.',
		},
		instructions: {
			en: [
				'Lie flat on the bench holding a dumbbell in each hand at chest level.',
				'Press the dumbbells up until arms are fully extended.',
				'Lower the dumbbells back to chest level with control.',
			],
			de: [
				'Lege dich flach auf die Bank und halte je eine Kurzhantel auf Brusthöhe.',
				'Drücke die Kurzhanteln hoch, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert zurück auf Brusthöhe.',
			],
		},
	},
	'incline-bench-press-dumbbell': {
		overview: {
			en: 'Dumbbell press on an incline bench targeting the upper chest and front deltoids.',
			de: 'Kurzhantel-Schrägbankdrücken für die obere Brust und vordere Schultern.',
		},
		instructions: {
			en: [
				'Set the bench to a 30-45 degree incline.',
				'Hold a dumbbell in each hand at chest level.',
				'Press the dumbbells up until arms are fully extended.',
				'Lower with control.',
			],
			de: [
				'Stelle die Bank auf 30–45 Grad Neigung.',
				'Halte je eine Kurzhantel auf Brusthöhe.',
				'Drücke die Kurzhanteln hoch, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert ab.',
			],
		},
	},
	'chest-fly-dumbbell': {
		overview: {
			en: 'Dumbbell fly on a flat bench isolating the chest through a wide arc of motion.',
			de: 'Kurzhantel-Fliegende auf der Flachbank zur Isolation der Brustmuskulatur.',
		},
		instructions: {
			en: [
				'Lie flat on the bench and hold the dumbbells above your chest, palms facing each other, elbows slightly bent.',
				'Lower the dumbbells out to the sides in a wide arc to about chest height. The bend in your elbows stays the same.',
				'Bring the dumbbells back together above your chest in the same arc.',
			],
			de: [
				'Lege dich flach auf die Bank und halte die Kurzhanteln über der Brust, Handflächen zueinander, Ellbogen leicht gebeugt.',
				'Senke die Kurzhanteln in einem weiten Bogen zur Seite bis etwa auf Brusthöhe. Der Winkel in den Ellbogen bleibt gleich.',
				'Führe die Kurzhanteln im selben Bogen wieder über der Brust zusammen.',
			],
		},
	},
	'cable-crossover': {
		overview: {
			en: 'Cable exercise bringing the handles together to isolate the chest with constant tension.',
			de: 'Kabelübung, die die Griffe zusammenführt, um die Brust mit konstanter Spannung zu isolieren.',
		},
		instructions: {
			en: [
				'Set both pulleys to the highest position and grip the handles.',
				'Step forward and bring the handles together in front of your chest in a hugging motion.',
				'Slowly return to the starting position.',
			],
			de: [
				'Stelle beide Kabelzüge auf die höchste Position und greife die Griffe.',
				'Mache einen Schritt nach vorn und führe die Griffe in einer Umarmungsbewegung vor der Brust zusammen.',
				'Kehre langsam in die Ausgangsposition zurück.',
			],
		},
	},
	'bent-over-row-barbell': {
		overview: {
			en: 'Barbell row in a bent-over position targeting the lats, traps, and rear deltoids.',
			de: 'Langhantel-Rudern in vorgebeugter Position für Latissimus, Trapezius und hintere Schultern.',
		},
		instructions: {
			en: [
				'Stand with your feet shoulder-width apart and grip the barbell overhand, slightly wider than your shoulders.',
				'Bend forward at the hips with your knees slightly bent and your back flat. The bar hangs from straight arms.',
				'Pull the bar to your upper abdomen, elbows close to your body.',
				'Lower the bar with control. Your torso stays still.',
			],
			de: [
				'Stelle die Füsse schulterbreit auf und greife die Langhantel im Obergriff etwas breiter als schulterbreit.',
				'Beuge dich mit leicht gebeugten Knien und flachem Rücken aus der Hüfte nach vorn. Die Stange hängt an gestreckten Armen.',
				'Ziehe die Stange zum oberen Bauch, die Ellbogen nah am Körper.',
				'Senke die Stange kontrolliert ab. Der Oberkörper bleibt still.',
			],
		},
	},
	'deadlift-barbell': {
		overview: {
			en: 'Fundamental barbell lift targeting the entire posterior chain for full-body strength.',
			de: 'Grundlegende Langhantel-Übung für die gesamte hintere Kette und Ganzkörperkraft.',
		},
		instructions: {
			en: [
				'Stand with feet hip-width apart, barbell over mid-foot.',
				'Bend at hips and knees, grip the bar just outside your knees.',
				'Keep your back flat, chest up, and drive through your heels to stand up.',
				'Lower the bar back to the floor with control.',
			],
			de: [
				'Stelle dich hüftbreit hin, die Langhantel über der Fussmitte.',
				'Beuge Hüfte und Knie und greife die Stange knapp ausserhalb der Knie.',
				'Halte den Rücken gerade und die Brust raus, drücke durch die Fersen und richte dich auf.',
				'Senke die Stange kontrolliert zurück zum Boden.',
			],
		},
	},
	'lat-pulldown-cable': {
		overview: {
			en: 'Cable pulldown targeting the lats and upper back for vertical pulling strength.',
			de: 'Zugübung am Kabel für Latissimus und oberen Rücken, eine gute Vorstufe zum Klimmzug.',
		},
		instructions: {
			en: [
				'Sit at the machine and set the pad tight against your thighs. Grip the bar overhand, wider than your shoulders.',
				'Pull the bar down to your upper chest, leading with your elbows and without swinging back.',
				'Let the bar rise slowly until your arms are straight.',
			],
			de: [
				'Setze dich an die Maschine und stelle das Polster fest an die Oberschenkel. Greife die Stange im Obergriff breiter als schulterbreit.',
				'Ziehe die Stange zur oberen Brust, die Ellbogen führen, ohne Schwung nach hinten.',
				'Lass die Stange langsam hoch, bis die Arme gestreckt sind.',
			],
		},
	},
	'seated-row-cable': {
		overview: {
			en: 'Cable row performed seated to target the mid-back, lats, and rear deltoids.',
			de: 'Kabelrudern im Sitzen für den mittleren Rücken, Latissimus und hintere Schultern.',
		},
		instructions: {
			en: [
				'Sit with your feet on the platform, knees slightly bent and back upright. Grip the handle with straight arms.',
				'Pull the handle to your abdomen and squeeze your shoulder blades together.',
				'Let the handle return slowly until your arms are straight. Your back stays upright.',
			],
			de: [
				'Setze dich hin, die Füsse auf der Plattform, Knie leicht gebeugt, Rücken aufrecht. Greife den Griff mit gestreckten Armen.',
				'Ziehe den Griff zum Bauch und drücke die Schulterblätter zusammen.',
				'Lass den Griff langsam zurück, bis die Arme gestreckt sind. Der Rücken bleibt aufrecht.',
			],
		},
	},
	't-bar-row': {
		overview: {
			en: 'Barbell row using a landmine setup to target the lats and mid-back with heavy loads.',
			de: 'Langhantel-Rudern mit Landmine-Aufbau für Latissimus und mittleren Rücken mit schweren Gewichten.',
		},
		instructions: {
			en: [
				'Stand over the bar of the T-bar row or landmine and grip the handle.',
				'Bend forward at the hips with a flat back and slightly bent knees, arms straight.',
				'Pull the handle to your abdomen and squeeze your shoulder blades together.',
				'Lower with control. Your torso stays still.',
			],
			de: [
				'Stelle dich über die Stange der T-Bar- oder Landmine-Station und fasse den Griff.',
				'Beuge dich mit flachem Rücken und leicht gebeugten Knien aus der Hüfte nach vorn, die Arme sind gestreckt.',
				'Ziehe den Griff zum Bauch und drücke die Schulterblätter zusammen.',
				'Senke das Gewicht kontrolliert ab. Der Oberkörper bleibt still.',
			],
		},
	},
	'incline-row-dumbbell': {
		overview: {
			en: 'Dumbbell row on an incline bench for strict upper back isolation with chest support.',
			de: 'Kurzhantel-Rudern auf der Schrägbank für strikte Isolation des oberen Rückens.',
		},
		instructions: {
			en: [
				'Lie face down on an incline bench set to about 30-45 degrees.',
				'Hold a dumbbell in each hand with arms hanging straight down.',
				'Row the dumbbells up to your sides, squeezing your shoulder blades together.',
				'Lower with control.',
			],
			de: [
				'Lege dich bäuchlings auf eine 30–45 Grad geneigte Schrägbank.',
				'Halte in jeder Hand eine Kurzhantel, die Arme hängen nach unten.',
				'Ziehe die Kurzhanteln zu den Seiten und drücke die Schulterblätter zusammen.',
				'Senke sie kontrolliert ab.',
			],
		},
	},
	'face-pull-cable': {
		overview: {
			en: 'Cable exercise targeting the rear deltoids, traps, and rotator cuff for shoulder health.',
			de: 'Kabelübung für hintere Schultern, Trapezius und Rotatorenmanschette zur Schultergesundheit.',
		},
		instructions: {
			en: [
				'Attach a rope to the cable at face height. Grip both ends and step back until your arms are straight.',
				'Pull the rope towards your face with your elbows high and wide, and move the ends apart.',
				'Finish with your hands beside your ears, knuckles pointing up.',
				'Return slowly until your arms are straight.',
			],
			de: [
				'Befestige ein Seil auf Gesichtshöhe am Kabelzug. Greife beide Enden und gehe zurück, bis die Arme gestreckt sind.',
				'Ziehe das Seil zum Gesicht, die Ellbogen hoch und weit aussen, und führe die Enden auseinander.',
				'Am Ende sind die Hände neben den Ohren, die Knöchel zeigen nach oben.',
				'Kehre langsam zurück, bis die Arme gestreckt sind.',
			],
		},
	},
	'overhead-press-barbell': {
		overview: {
			en: 'Barbell press overhead targeting the anterior deltoids, triceps, and upper chest.',
			de: 'Langhantel-Überkopfdrücken für vordere Schultern, Trizeps und obere Brust.',
		},
		instructions: {
			en: [
				'Stand with feet shoulder-width apart, barbell at shoulder height.',
				'Press the bar overhead until arms are fully extended.',
				'Lower the bar back to shoulder height with control.',
			],
			de: [
				'Stelle dich schulterbreit hin, die Langhantel auf Schulterhöhe.',
				'Drücke die Stange über den Kopf, bis die Arme gestreckt sind.',
				'Senke sie kontrolliert auf Schulterhöhe ab.',
			],
		},
	},
	'lateral-raise-cable': {
		overview: {
			en: 'Cable raise to the side targeting the lateral deltoids for shoulder width.',
			de: 'Kabel-Seitheben für die seitliche Schultermuskulatur.',
		},
		instructions: {
			en: [
				'Stand sideways to a low cable pulley, gripping the handle with the far hand.',
				'Raise your arm out to the side until parallel to the floor.',
				'Lower with control.',
			],
			de: [
				'Stelle dich seitlich zu einem tiefen Kabelzug und greife den Griff mit der entfernten Hand.',
				'Hebe den Arm zur Seite, bis er parallel zum Boden ist.',
				'Senke ihn kontrolliert ab.',
			],
		},
	},
	'upright-row-barbell': {
		overview: {
			en: 'Barbell pull along the body to the upper chest, for the side shoulders and the upper traps.',
			de: 'Zug mit der Langhantel am Körper entlang bis zur oberen Brust, für seitliche Schultern und oberen Trapezmuskel.',
		},
		instructions: {
			en: [
				'Stand and hold the barbell in front of your thighs, overhand, hands slightly narrower than your shoulders.',
				'Pull the bar up along your body to your upper chest, elbows leading. Stop when your elbows reach shoulder height.',
				'Lower with control. Pull less high if your shoulders hurt.',
			],
			de: [
				'Stehe aufrecht und halte die Langhantel im Obergriff vor den Oberschenkeln, die Hände etwas enger als schulterbreit.',
				'Ziehe die Stange am Körper entlang zur oberen Brust, die Ellbogen führen. Stoppe, wenn die Ellbogen auf Schulterhöhe sind.',
				'Senke sie kontrolliert ab. Ziehe weniger hoch, wenn die Schultern schmerzen.',
			],
		},
	},
	'shrug-barbell': {
		overview: {
			en: 'Barbell shrug targeting the upper traps for neck and shoulder development.',
			de: 'Langhantel-Schulterheben für den oberen Trapezius.',
		},
		instructions: {
			en: [
				'Stand holding a barbell with arms extended.',
				'Shrug your shoulders straight up towards your ears.',
				'Hold briefly at the top, then lower with control.',
			],
			de: [
				'Stehe aufrecht und halte eine Langhantel mit gestreckten Armen.',
				'Ziehe die Schultern gerade nach oben zu den Ohren.',
				'Halte oben kurz und senke sie dann kontrolliert ab.',
			],
		},
	},
	'shrug-dumbbell': {
		overview: {
			en: 'Dumbbell shrug targeting the upper traps with independent arm movement.',
			de: 'Kurzhantel-Schulterheben für den oberen Trapezius mit unabhängiger Armbewegung.',
		},
		instructions: {
			en: [
				'Stand holding dumbbells at your sides.',
				'Shrug your shoulders straight up towards your ears.',
				'Hold briefly at the top, then lower with control.',
			],
			de: [
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten.',
				'Ziehe die Schultern gerade nach oben zu den Ohren.',
				'Halte oben kurz und senke sie dann kontrolliert ab.',
			],
		},
	},
	'bicep-curl-barbell': {
		overview: {
			en: 'Barbell curl targeting the biceps for arm strength and size.',
			de: 'Langhantel-Bizepscurl für Armkraft und -aufbau.',
		},
		instructions: {
			en: [
				'Stand and hold a barbell with an underhand grip at shoulder width, arms straight.',
				'Curl the bar towards your shoulders. Your elbows stay at your sides.',
				'Lower with control until your arms are straight.',
			],
			de: [
				'Stehe aufrecht und halte eine Langhantel schulterbreit im Untergriff, die Arme gestreckt.',
				'Beuge die Ellbogen und hebe die Stange zu den Schultern. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'bicep-curl-dumbbell': {
		overview: {
			en: 'Dumbbell curl targeting the biceps with independent arm movement for balanced development.',
			de: 'Kurzhantel-Bizepscurl mit unabhängiger Armbewegung für ausgeglichene Entwicklung.',
		},
		instructions: {
			en: [
				'Stand and hold a dumbbell in each hand at your sides, palms forward.',
				'Curl the dumbbells towards your shoulders. Your elbows stay at your sides.',
				'Lower with control until your arms are straight.',
			],
			de: [
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten, die Handflächen nach vorn.',
				'Beuge die Ellbogen und hebe die Kurzhanteln zu den Schultern. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'hammer-curl-dumbbell': {
		overview: {
			en: 'Dumbbell curl with neutral grip targeting the biceps, brachialis, and forearms.',
			de: 'Kurzhantel-Curl mit Neutralgriff für Bizeps, Brachialis und Unterarme.',
		},
		instructions: {
			en: [
				'Stand and hold a dumbbell in each hand at your sides, palms facing each other.',
				'Curl the dumbbells towards your shoulders without turning your hands. Your elbows stay at your sides.',
				'Lower with control until your arms are straight.',
			],
			de: [
				'Stehe aufrecht und halte die Kurzhanteln an den Seiten, die Handflächen zueinander.',
				'Beuge die Ellbogen und hebe die Kurzhanteln zu den Schultern, ohne die Hände zu drehen. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'preacher-curl-barbell': {
		overview: {
			en: 'Barbell curl on a preacher bench to isolate the biceps and limit momentum.',
			de: 'Langhantel-Curl auf der Scottbank zur Isolation des Bizeps ohne Schwung.',
		},
		instructions: {
			en: [
				'Sit at a preacher bench with upper arms resting on the pad.',
				'Grip the barbell with an underhand grip.',
				'Curl the bar up, then lower with control.',
			],
			de: [
				'Setze dich an eine Scottbank, die Oberarme liegen auf dem Polster.',
				'Greife die Langhantel im Untergriff.',
				'Hebe die Stange, indem du die Ellbogen beugst, und senke sie dann kontrolliert ab.',
			],
		},
	},
	'concentration-curl-dumbbell': {
		overview: {
			en: 'Seated single-arm dumbbell curl for strict biceps isolation.',
			de: 'Einarmiger Kurzhantel-Curl im Sitzen für strikte Bizeps-Isolation.',
		},
		instructions: {
			en: [
				'Sit on a bench with your legs apart, a dumbbell in one hand. Rest your elbow against the inside of your thigh, arm straight.',
				'Curl the dumbbell towards your shoulder. Your upper arm stays still.',
				'Lower with control. Finish your reps, then switch arms.',
			],
			de: [
				'Setze dich mit gespreizten Beinen auf eine Bank, eine Kurzhantel in der Hand. Stütze den Ellbogen an die Innenseite des Oberschenkels, der Arm ist gestreckt.',
				'Beuge den Ellbogen und hebe die Kurzhantel zur Schulter. Der Oberarm bleibt still.',
				'Senke sie kontrolliert ab. Mache alle Wiederholungen und wechsle dann den Arm.',
			],
		},
	},
	'cable-curl': {
		overview: {
			en: 'Cable curl targeting the biceps with constant tension throughout the range of motion.',
			de: 'Kabel-Bizepscurl mit konstanter Spannung über den gesamten Bewegungsumfang.',
		},
		instructions: {
			en: [
				'Stand facing a low cable pulley and grip a straight or EZ bar underhand, arms straight.',
				'Curl the bar towards your shoulders. Your elbows stay at your sides.',
				'Lower with control until your arms are straight.',
			],
			de: [
				'Stelle dich vor einen tiefen Kabelzug und greife eine gerade oder SZ-Stange im Untergriff, die Arme gestreckt.',
				'Beuge die Ellbogen und hebe die Stange zu den Schultern. Die Ellbogen bleiben an den Seiten.',
				'Senke sie kontrolliert ab, bis die Arme gestreckt sind.',
			],
		},
	},
	'tricep-pushdown-cable': {
		overview: {
			en: 'Cable pushdown targeting the triceps for arm definition and pressing strength.',
			de: 'Kabel-Trizepsdrücken für Armdefinition und Druckkraft.',
		},
		instructions: {
			en: [
				'Stand facing a high cable pulley and grip the bar or rope, elbows bent and close to your sides.',
				'Push down until your arms are straight. Your upper arms stay still.',
				'Return slowly to the starting position.',
			],
			de: [
				'Stelle dich vor einen hohen Kabelzug und greife die Stange oder das Seil, die Ellbogen gebeugt und nah am Körper.',
				'Drücke nach unten, bis die Arme gestreckt sind. Die Oberarme bleiben still.',
				'Kehre langsam in die Ausgangsposition zurück.',
			],
		},
	},
	'skullcrusher-barbell': {
		overview: {
			en: 'Barbell lying extension targeting the triceps by lowering the bar toward the forehead.',
			de: 'Liegende Langhantel-Trizepsextension, bei der die Stange zur Stirn abgesenkt wird.',
		},
		instructions: {
			en: [
				'Lie flat on a bench holding a barbell with arms extended above your chest.',
				'Lower the bar towards your forehead by bending at the elbows.',
				'Extend the arms back to the starting position.',
			],
			de: [
				'Lege dich flach auf eine Bank und halte eine Langhantel mit gestreckten Armen über der Brust.',
				'Beuge die Ellbogen und senke die Stange zur Stirn. Die Oberarme bleiben still.',
				'Strecke die Arme wieder.',
			],
		},
	},
	'overhead-tricep-extension-dumbbell': {
		overview: {
			en: 'Dumbbell extension overhead targeting the long head of the triceps.',
			de: 'Kurzhantel-Überkopfextension für den langen Trizepskopf.',
		},
		instructions: {
			en: [
				'Sit or stand and hold one dumbbell overhead with both hands, arms straight.',
				'Bend your elbows and lower the dumbbell behind your head. Your upper arms stay still beside your head.',
				'Straighten your arms again.',
			],
			de: [
				'Sitze oder stehe und halte eine Kurzhantel mit beiden Händen über dem Kopf, die Arme gestreckt.',
				'Beuge die Ellbogen und senke die Kurzhantel hinter den Kopf. Die Oberarme bleiben neben dem Kopf und still.',
				'Strecke die Arme wieder.',
			],
		},
	},
	'kickback-dumbbell': {
		overview: {
			en: 'Dumbbell kickback targeting the triceps through elbow extension behind the body.',
			de: 'Kurzhantel-Kickback für den Trizeps durch Armstreckung hinter dem Körper.',
		},
		instructions: {
			en: [
				'Hold a dumbbell in each hand and bend forward at the hips with a flat back. Keep your upper arms along your torso, elbows bent to 90 degrees.',
				'Straighten your arms backwards. Only your forearms move.',
				'Return with control.',
			],
			de: [
				'Halte in jeder Hand eine Kurzhantel und beuge dich mit flachem Rücken aus der Hüfte nach vorn. Die Oberarme liegen am Oberkörper, die Ellbogen sind 90 Grad gebeugt.',
				'Strecke die Arme nach hinten. Nur die Unterarme bewegen sich.',
				'Kehre kontrolliert zurück.',
			],
		},
	},
	'squat-barbell': {
		overview: {
			en: 'Fundamental barbell squat targeting the quads, glutes, and hamstrings for lower body strength.',
			de: 'Grundlegende Langhantel-Kniebeuge für Quadrizeps, Gesäss und hintere Oberschenkel.',
		},
		instructions: {
			en: [
				'Position the barbell on your upper back (high bar) or rear deltoids (low bar).',
				'Stand with feet shoulder-width apart.',
				'Squat down until thighs are at least parallel to the floor.',
				'Drive through your heels to stand back up.',
			],
			de: [
				'Lege die Langhantel auf den oberen Rücken (High Bar) oder die hinteren Schultern (Low Bar).',
				'Stelle die Füsse schulterbreit auf.',
				'Gehe in die Hocke, bis die Oberschenkel mindestens parallel zum Boden sind.',
				'Drücke dich durch die Fersen wieder hoch.',
			],
		},
	},
	'front-squat-barbell': {
		overview: {
			en: 'Barbell squat with front rack position emphasizing the quads and core.',
			de: 'Langhantel-Kniebeuge mit Frontrack-Position für Quadrizeps und Rumpf.',
		},
		instructions: {
			en: [
				'Position the barbell across the front of your shoulders.',
				'Squat down, keeping the elbows high and torso upright.',
				'Drive through your heels to stand back up.',
			],
			de: [
				'Lege die Langhantel vorn auf die Schultern.',
				'Gehe in die Hocke, die Ellbogen bleiben hoch und der Oberkörper aufrecht.',
				'Drücke dich durch die Fersen wieder hoch.',
			],
		},
	},
	'leg-press-machine': {
		overview: {
			en: 'Machine press targeting the quads, glutes, and hamstrings with guided resistance.',
			de: 'Maschinenbeinpresse für Quadrizeps, Gesäss und hintere Oberschenkel mit geführtem Widerstand.',
		},
		instructions: {
			en: [
				'Sit in the machine with your back against the pad, feet shoulder-width apart on the platform.',
				'Lower the platform until your knees are bent to about 90 degrees. Your lower back and seat stay on the pad.',
				'Push the platform back up without locking your knees.',
			],
			de: [
				'Setze dich in die Beinpresse, der Rücken liegt am Polster, die Füsse stehen schulterbreit auf der Plattform.',
				'Senke die Plattform, bis die Knie etwa 90 Grad gebeugt sind. Unterer Rücken und Gesäss bleiben auf dem Polster.',
				'Drücke die Plattform zurück, ohne die Knie ganz durchzustrecken.',
			],
		},
	},
	'jump-split-dumbbell': {
		overview: {
			en: 'Jumping lunge with a dumbbell in each hand and a leg switch in the air. It builds explosive power in the quads and glutes; use light weights.',
			de: 'Sprung-Ausfallschritt mit Kurzhanteln und Beinwechsel in der Luft. Er trainiert die Explosivkraft von Quadrizeps und Gesäss; nimm leichte Gewichte.',
		},
		instructions: {
			en: [
				'Hold a light dumbbell in each hand, arms hanging at your sides. Start in a lunge, both knees bent to about 90 degrees and your back knee just above the floor.',
				'Jump up explosively with your core engaged. The dumbbells stay beside your body.',
				'Switch legs in the air, so that the back leg comes to the front.',
				'Land softly on the balls of your feet, sink straight into the next lunge and repeat, switching legs with every jump.',
			],
			de: [
				'Halte in jeder Hand eine leichte Kurzhantel, die Arme hängen seitlich. Beginne im Ausfallschritt, beide Knie etwa 90 Grad gebeugt, das hintere Knie knapp über dem Boden.',
				'Springe explosiv nach oben, Rumpf angespannt. Die Hanteln bleiben neben dem Körper.',
				'Wechsle in der Luft die Beine, sodass das hintere Bein nach vorn kommt.',
				'Lande weich auf den Fussballen, gehe direkt in den nächsten Ausfallschritt und wiederhole mit Beinwechsel bei jedem Sprung.',
			],
		},
	},
	'leg-extension-machine': {
		overview: {
			en: 'Machine exercise isolating the quadriceps through knee extension.',
			de: 'Maschinenübung zur Isolation des Quadrizeps durch Kniestreckung.',
		},
		instructions: {
			en: [
				'Sit in the leg extension machine with the pad against your lower shins.',
				'Extend your legs until they are straight.',
				'Lower with control.',
			],
			de: [
				'Setze dich in die Maschine, das Polster liegt unten an den Schienbeinen.',
				'Strecke die Beine, bis sie gerade sind.',
				'Senke das Gewicht kontrolliert ab.',
			],
		},
	},
	'leg-curl-machine': {
		overview: {
			en: 'Machine exercise isolating the hamstrings through knee flexion.',
			de: 'Maschinenübung zur Isolation der hinteren Oberschenkel durch Kniebeugung.',
		},
		instructions: {
			en: [
				'Lie face down on the leg curl machine with the pad against the back of your ankles.',
				'Curl your legs up towards your glutes.',
				'Lower with control.',
			],
			de: [
				'Lege dich bäuchlings auf die Maschine, das Polster liegt hinten an den Knöcheln.',
				'Ziehe die Fersen zum Gesäss.',
				'Senke das Gewicht kontrolliert ab.',
			],
		},
	},
	'romanian-deadlift-barbell': {
		overview: {
			en: 'Barbell hip hinge targeting the hamstrings, glutes, and lower back with a stretch emphasis.',
			de: 'Hüftbeuge mit der Langhantel und fast gestreckten Beinen, für hintere Oberschenkel, Gesäss und unteren Rücken.',
		},
		instructions: {
			en: [
				'Stand and hold a barbell with an overhand grip in front of your thighs.',
				'Push your hips back and bend forward with a straight back, knees only slightly bent.',
				'Lower the bar along your legs until you feel a stretch in your hamstrings.',
				'Push your hips forward to stand back up.',
			],
			de: [
				'Stehe aufrecht und halte eine Langhantel im Obergriff vor den Oberschenkeln.',
				'Schiebe das Gesäss nach hinten und beuge dich mit geradem Rücken nach vorn, die Knie nur leicht gebeugt.',
				'Senke die Stange an den Beinen entlang, bis du eine Dehnung in den hinteren Oberschenkeln spürst.',
				'Schiebe die Hüfte nach vorn und richte dich wieder auf.',
			],
		},
	},
	'glute-bridge': {
		overview: {
			en: 'Bodyweight hip lift from the floor that targets the glutes, gentle on the back.',
			de: 'Hüftheben vom Boden mit Eigengewicht für das Gesäss, schonend für den Rücken.',
		},
		instructions: {
			en: [
				'Lie on your back with your knees bent and your feet flat on the floor, hip-width apart.',
				'Drive through your heels and lift your hips until your knees, hips and shoulders form a straight line.',
				'Squeeze your glutes briefly at the top without arching your lower back.',
				'Lower with control.',
			],
			de: [
				'Lege dich auf den Rücken, die Knie gebeugt, die Füsse hüftbreit flach auf dem Boden.',
				'Drücke durch die Fersen und hebe die Hüfte, bis Knie, Hüfte und Schultern eine gerade Linie bilden.',
				'Spanne oben kurz das Gesäss an, ohne ins Hohlkreuz zu gehen.',
				'Senke die Hüfte kontrolliert ab.',
			],
		},
	},
	'kettlebell-swing': {
		overview: {
			en: 'Explosive hip hinge that trains the glutes and hamstrings and gets the heart rate up.',
			de: 'Explosive Hüftstreckung, die Gesäss und hintere Oberschenkel trainiert und den Puls hochtreibt.',
		},
		instructions: {
			en: [
				'Stand with your feet a little wider than your shoulders, the kettlebell a short step in front of you.',
				'Hinge at the hips with a flat back, grip the kettlebell with both hands and swing it back between your legs.',
				'Snap your hips forward. The kettlebell floats up to chest height, your arms only guide it.',
				'Let it swing back down between your legs and go straight into the next repetition.',
			],
			de: [
				'Stelle dich etwas breiter als schulterbreit hin, die Kettlebell einen kleinen Schritt vor dir.',
				'Beuge dich mit geradem Rücken aus der Hüfte, greife die Kettlebell mit beiden Händen und schwinge sie zwischen den Beinen nach hinten.',
				'Strecke die Hüfte explosiv. Die Kettlebell steigt bis auf Brusthöhe, die Arme führen sie nur.',
				'Lass sie zwischen den Beinen zurückschwingen und gehe direkt in die nächste Wiederholung.',
			],
		},
	},
	'chest-press-machine': {
		overview: {
			en: 'Seated machine press for the chest, with a fixed path that is easy to learn.',
			de: 'Drücken im Sitzen für die Brust, mit fester Führung und leicht zu lernen.',
		},
		instructions: {
			en: [
				'Set the seat so that the handles are level with the middle of your chest. Sit with your back against the pad.',
				'Push the handles forward until your arms are almost straight.',
				'Return slowly until you feel a light stretch in your chest, without putting the weight down.',
			],
			de: [
				'Stelle den Sitz so ein, dass die Griffe auf Höhe der Brustmitte sind. Lehne den Rücken ans Polster.',
				'Drücke die Griffe nach vorn, bis die Arme fast gestreckt sind.',
				'Führe sie langsam zurück, bis du eine leichte Dehnung in der Brust spürst, ohne das Gewicht abzusetzen.',
			],
		},
	},
	'chest-fly-machine': {
		overview: {
			en: 'Machine fly that isolates the chest through a wide arc with steady resistance.',
			de: 'Isoliert die Brust in einem weiten Bogen mit gleichmässigem Widerstand.',
		},
		instructions: {
			en: [
				'Sit with your back against the pad, the handles at chest height and your elbows slightly bent.',
				'Bring the handles together in front of your chest in a wide arc.',
				'Squeeze your chest briefly, then open your arms slowly until they are level with your body.',
			],
			de: [
				'Lehne den Rücken ans Polster, die Griffe sind auf Brusthöhe, die Ellbogen leicht gebeugt.',
				'Führe die Griffe in einem weiten Bogen vor der Brust zusammen.',
				'Spanne die Brust kurz an und öffne die Arme dann langsam, bis sie auf Höhe des Körpers sind.',
			],
		},
	},
	'hip-abduction-machine': {
		overview: {
			en: 'Seated machine exercise for the outer glutes, which keep the hips stable.',
			de: 'Übung im Sitzen für das seitliche Gesäss, das die Hüfte stabilisiert.',
		},
		instructions: {
			en: [
				'Sit with your back against the pad and the pads on the outside of your knees.',
				'Push your knees apart as far as is comfortable.',
				'Hold briefly, then bring your knees back together slowly, without letting the weight drop.',
			],
			de: [
				'Lehne den Rücken ans Polster, die Beinpolster liegen aussen an den Knien.',
				'Drücke die Knie so weit wie angenehm nach aussen.',
				'Halte kurz und führe die Knie dann langsam zusammen, ohne das Gewicht fallen zu lassen.',
			],
		},
	},
	'calf-raise-machine': {
		overview: {
			en: 'Machine calf raise targeting the gastrocnemius and soleus for lower leg strength.',
			de: 'Maschinelles Wadenheben für Gastrocnemius und Soleus.',
		},
		instructions: {
			en: [
				'Stand with your shoulders under the pads and the balls of your feet on the edge of the platform, knees straight.',
				'Lower your heels as far as is comfortable.',
				'Push up onto your toes as high as possible.',
				'Lower with control.',
			],
			de: [
				'Stelle dich mit den Schultern unter die Polster und mit den Fussballen auf die Kante der Plattform, die Knie gestreckt.',
				'Senke die Fersen so weit ab, wie es angenehm ist.',
				'Drücke dich so hoch wie möglich auf die Zehenspitzen.',
				'Senke dich kontrolliert ab.',
			],
		},
	},
	'nordic-hamstring-curl': {
		overview: {
			en: 'Bodyweight eccentric exercise for extreme hamstring strengthening and injury prevention.',
			de: 'Exzentrische Körpergewichtsübung zur intensiven Stärkung der hinteren Oberschenkel und Verletzungsprävention.',
		},
		instructions: {
			en: [
				'Kneel on a pad with your ankles secured under a sturdy object or by a partner.',
				'Keep your body straight from knees to head.',
				'Slowly lower yourself forward by extending at the knees, resisting with your hamstrings.',
				'Lower as far as you can control, then push off the ground lightly to return to the start.',
			],
			de: [
				'Knie dich auf ein Polster, die Knöchel sind unter einem festen Gegenstand oder von einem Partner gesichert.',
				'Halte den Körper von den Knien bis zum Kopf gerade.',
				'Senke dich langsam nach vorn, indem sich die Knie strecken, und bremse mit den hinteren Oberschenkeln.',
				'Gehe so weit, wie du es kontrollieren kannst, und drücke dich dann leicht vom Boden ab, um zurückzukommen.',
			],
		},
	},
	'hack-squat-machine': {
		overview: {
			en: 'Machine squat variation targeting the quads with back support and guided movement.',
			de: 'Maschinengestützte Kniebeuge-Variante für den Quadrizeps mit Rückenunterstützung.',
		},
		instructions: {
			en: [
				'Place your shoulders under the pads and your back against the backrest, feet shoulder-width apart on the platform. Release the safety catch.',
				'Bend your knees and go down until they are bent to at least 90 degrees. Your back stays on the pad.',
				'Push back up without locking your knees.',
			],
			de: [
				'Stelle dich mit den Schultern unter die Polster und dem Rücken an die Lehne, die Füsse schulterbreit auf der Plattform. Löse die Sicherung.',
				'Beuge die Knie auf mindestens 90 Grad. Der Rücken bleibt am Polster.',
				'Drücke dich wieder hoch, ohne die Knie ganz durchzustrecken.',
			],
		},
	},
	'decline-crunch': {
		overview: {
			en: 'Ab crunch on a decline bench to increase resistance and target the upper abdominals.',
			de: 'Bauchpressen auf der Negativbank für erhöhten Widerstand und Fokus auf die obere Bauchmuskulatur.',
		},
		instructions: {
			en: [
				'Lie on a decline bench with your feet secured under the pads.',
				'Place hands behind your head or across your chest.',
				'Curl your upper body up towards your knees.',
				'Lower with control.',
			],
			de: [
				'Lege dich auf eine Negativbank, die Füsse sind unter den Polstern gesichert.',
				'Lege die Hände hinter den Kopf oder vor die Brust.',
				'Rolle den Oberkörper Richtung Knie auf.',
				'Senke ihn kontrolliert ab.',
			],
		},
	},
	'flat-leg-raise': {
		overview: {
			en: 'Lying leg raise targeting the lower abs and hip flexors.',
			de: 'Beinheben im Liegen für die untere Bauchmuskulatur und Hüftbeuger.',
		},
		instructions: {
			en: [
				'Lie on your back on a bench or the floor, legs straight. Place your hands at your sides or under your hips.',
				'Raise your legs until they point straight up.',
				'Lower them slowly without touching the floor, only as far as your lower back stays down.',
			],
			de: [
				'Lege dich auf einer Bank oder dem Boden auf den Rücken, die Beine gestreckt. Lege die Hände neben oder unter die Hüfte.',
				'Hebe die Beine, bis sie senkrecht nach oben zeigen.',
				'Senke sie langsam, ohne den Boden zu berühren und nur so weit, wie der untere Rücken unten bleibt.',
			],
		},
	},
	'hanging-leg-raise': {
		overview: {
			en: 'Hanging exercise targeting the lower abs and hip flexors through leg raises.',
			de: 'Hängendes Beinheben für die untere Bauchmuskulatur und Hüftbeuger.',
		},
		instructions: {
			en: [
				'Hang from a pull-up bar with arms extended.',
				'Raise your legs, straight and together, until they are parallel to the floor (or higher).',
				'Hold briefly, then lower with control, without swinging.',
			],
			de: [
				'Hänge dich mit gestreckten Armen an eine Klimmzugstange.',
				'Hebe die Beine gestreckt und zusammen, bis sie parallel zum Boden sind oder höher.',
				'Halte kurz und senke sie dann kontrolliert und ohne Schwung ab.',
			],
		},
	},
	'cable-crunch': {
		overview: {
			en: 'Kneeling cable exercise targeting the abdominals with adjustable resistance.',
			de: 'Kniender Kabel-Crunch für die Bauchmuskulatur mit einstellbarem Widerstand.',
		},
		instructions: {
			en: [
				'Kneel facing a high cable pulley and hold the ends of the rope on either side of your head.',
				'Round your back and bring your elbows towards your knees. Your hips stay still.',
				'Return with control.',
			],
			de: [
				'Knie dich vor einen hohen Kabelzug und halte die Seilenden links und rechts neben dem Kopf.',
				'Runde den Rücken und führe die Ellbogen Richtung Knie. Die Hüfte bleibt still.',
				'Kehre kontrolliert zurück.',
			],
		},
	},
	'ab-wheel-rollout': {
		overview: {
			en: 'Core exercise with an ab wheel: the abs keep the back from sagging while you roll forward.',
			de: 'Rumpfübung mit dem Bauchroller: Die Bauchmuskeln verhindern, dass der Rücken beim Vorrollen durchhängt.',
		},
		instructions: {
			en: [
				'Kneel on a soft mat and hold the ab wheel on the floor in front of you, arms straight.',
				'Brace your abs and roll forward only as far as your lower back doesn\'t sag.',
				'Pull yourself back to the start with your abs.',
			],
			de: [
				'Knie dich auf eine weiche Matte und halte den Bauchroller mit gestreckten Armen vor dir auf dem Boden.',
				'Spanne den Bauch an und rolle nur so weit nach vorn, wie der untere Rücken nicht durchhängt.',
				'Ziehe dich mit den Bauchmuskeln zurück in die Ausgangsposition.',
			],
		},
	},
	'running': {
		overview: {
			en: 'Cardiovascular exercise for endurance, leg strength, and overall fitness.',
			de: 'Ausdauertraining für Herz-Kreislauf-Fitness, Beinkraft und allgemeine Kondition.',
		},
		instructions: {
			en: [
				'Run upright with your eyes ahead and your shoulders relaxed.',
				'Take short, light steps; your feet land under your body, not far in front of it.',
				'Choose a pace at which you could still talk, and keep it for the time or distance you want.',
			],
			de: [
				'Laufe aufrecht, den Blick nach vorn, die Schultern locker.',
				'Mache kurze, leichte Schritte. Die Füsse setzen unter dem Körper auf, nicht weit davor.',
				'Wähle ein Tempo, bei dem du noch reden könntest, und halte es für die gewünschte Dauer oder Distanz.',
			],
		},
	},
	'walking': {
		overview: {
			en: 'Low-impact cardiovascular exercise for general health and active recovery.',
			de: 'Gelenkschonendes Ausdauertraining für allgemeine Gesundheit und aktive Erholung.',
		},
		instructions: {
			en: [
				'Walk at a brisk pace for the desired duration or distance.',
			],
			de: [
				'Gehe in zügigem Tempo für die gewünschte Dauer oder Distanz.',
			],
		},
	},
	'cycling-indoor': {
		overview: {
			en: 'Stationary bike cardio for endurance and lower body conditioning with adjustable intensity.',
			de: 'Stationäres Radfahren für Ausdauer und Beinkonditionierung mit einstellbarer Intensität.',
		},
		instructions: {
			en: [
				'Set the saddle so that your knee is still slightly bent when the pedal is at its lowest point.',
				'Sit down, place your feet on the pedals and hold the handlebars loosely. Start with low resistance.',
				'Pedal at a steady pace for the time or distance you want, back straight.',
				'Slow down gradually at the end to cool down.',
			],
			de: [
				'Stelle den Sattel so ein, dass das Knie am tiefsten Punkt des Pedals noch leicht gebeugt ist.',
				'Setze dich hin, stelle die Füsse auf die Pedale und halte den Lenker locker. Beginne mit wenig Widerstand.',
				'Tritt in gleichmässigem Tempo für die gewünschte Dauer oder Distanz, der Rücken bleibt gerade.',
				'Werde am Ende allmählich langsamer.',
			],
		},
	},
	'cycling-outdoor': {
		overview: {
			en: 'Outdoor cycling for cardiovascular fitness, leg strength, and endurance.',
			de: 'Radfahren im Freien für Herz-Kreislauf-Fitness, Beinkraft und Ausdauer.',
		},
		instructions: {
			en: [
				'Set the saddle so that your knee is still slightly bent when the pedal is at its lowest point.',
				'Choose a gear that lets you pedal smoothly and quickly without pushing hard.',
				'Ride at a steady pace for the time or distance you want. Wear a helmet.',
			],
			de: [
				'Stelle den Sattel so ein, dass das Knie am tiefsten Punkt des Pedals noch leicht gebeugt ist.',
				'Wähle einen Gang, in dem du flüssig und zügig treten kannst, ohne stark zu drücken.',
				'Fahre in gleichmässigem Tempo für die gewünschte Dauer oder Distanz. Trage einen Helm.',
			],
		},
	},
	'swimming': {
		overview: {
			en: 'Full-body low-impact cardio exercise improving endurance, strength, and flexibility.',
			de: 'Gelenkschonendes Ganzkörper-Ausdauertraining für Kraft, Ausdauer und Beweglichkeit.',
		},
		instructions: {
			en: [
				'Swim laps at a steady pace using your preferred stroke.',
			],
			de: [
				'Schwimme Bahnen in gleichmässigem Tempo in einem Schwimmstil deiner Wahl.',
			],
		},
	},
	'rowing-machine': {
		overview: {
			en: 'Machine-based full-body cardio targeting the back, legs, and arms in a pulling motion.',
			de: 'Rudergerät-Ganzkörper-Cardio für Rücken, Beine und Arme in einer Zugbewegung.',
		},
		instructions: {
			en: [
				'Strap your feet in and grip the handle. Start with bent knees, straight arms and your upper body leaning slightly forward.',
				'Push with your legs first, then lean your upper body back slightly, then pull the handle to just below your ribs.',
				'Go back in reverse order: straighten your arms, lean forward, and bend your knees once your hands have passed them.',
			],
			de: [
				'Schnalle die Füsse fest und nimm den Griff. Beginne mit gebeugten Knien, gestreckten Armen und leicht vorgelehntem Oberkörper.',
				'Drücke zuerst mit den Beinen, lehne dann den Oberkörper leicht zurück und ziehe zuletzt den Griff bis knapp unter die Rippen.',
				'Zurück geht es umgekehrt: Arme strecken, Oberkörper vorbeugen und die Knie erst beugen, wenn die Hände an ihnen vorbei sind.',
			],
		},
	},
	'rowing-outdoor': {
		overview: {
			en: 'On-water rowing for full-body cardiovascular fitness and upper body pulling strength.',
			de: 'Rudern auf dem Wasser für Ganzkörper-Ausdauer und Oberkörper-Zugkraft.',
		},
		instructions: {
			en: [
				'Place the blades in the water with bent knees and straight arms.',
				'Push with your legs, then lean back slightly, then pull the oars to your body.',
				'Lift the blades out, straighten your arms, lean forward and slide back calmly.',
				'Keep a steady rhythm for the time or distance you want.',
			],
			de: [
				'Setze die Ruderblätter mit gebeugten Knien und gestreckten Armen ins Wasser.',
				'Drücke mit den Beinen, lehne dich leicht zurück und ziehe dann die Ruder zum Körper.',
				'Hebe die Blätter aus dem Wasser, strecke die Arme, beuge dich vor und rolle ruhig nach vorn.',
				'Halte einen gleichmässigen Rhythmus für die gewünschte Dauer oder Distanz.',
			],
		},
	},
	'hiking': {
		overview: {
			en: 'Outdoor cardiovascular activity building leg endurance and overall fitness on varied terrain.',
			de: 'Outdoor-Ausdaueraktivität für Beinkraft und Fitness auf abwechslungsreichem Gelände.',
		},
		instructions: {
			en: [
				'Hike at a steady pace on trails or uneven terrain.',
			],
			de: [
				'Wandere in gleichmässigem Tempo auf Wegen oder in unebenem Gelände.',
			],
		},
	},
	'elliptical': {
		overview: {
			en: 'Low-impact machine cardio targeting the full body with minimal joint stress.',
			de: 'Gelenkschonendes Ganzkörper-Cardio auf dem Crosstrainer.',
		},
		instructions: {
			en: [
				'Step onto the pedals and hold the handles. Set resistance and incline, starting low.',
				'Move the pedals in a smooth, gliding motion at a steady pace.',
				'Push and pull the moving handles to work your arms too. Keep your back straight and your core engaged.',
				'Slow down gradually at the end to cool down.',
			],
			de: [
				'Steige auf die Pedale und halte die Griffe. Stelle Widerstand und Steigung ein, beginne niedrig.',
				'Bewege die Pedale gleichmässig und gleitend in konstantem Tempo.',
				'Schiebe und ziehe die beweglichen Griffe, um die Arme mitzutrainieren. Der Rücken bleibt gerade, der Rumpf angespannt.',
				'Werde am Ende allmählich langsamer.',
			],
		},
	},
	'stair-climber': {
		overview: {
			en: 'Machine cardio simulating stair climbing for leg strength and cardiovascular endurance.',
			de: 'Cardiogerät, das Treppensteigen simuliert, für Beinkraft und Ausdauer.',
		},
		instructions: {
			en: [
				'Step on, start slowly and place your whole foot on each step.',
				'Stay upright. Rest your hands only lightly on the rails, don\'t lean on them.',
				'Climb at a steady pace for the time you want, then slow down gradually.',
			],
			de: [
				'Steige auf, beginne langsam und setze den ganzen Fuss auf jede Stufe.',
				'Bleib aufrecht. Lege die Hände nur leicht auf die Handläufe, ohne dich abzustützen.',
				'Steige in gleichmässigem Tempo für die gewünschte Dauer und werde am Ende allmählich langsamer.',
			],
		},
	},
	'clean-and-press-barbell': {
		overview: {
			en: 'Compound barbell lift combining a clean and overhead press for full-body power.',
			de: 'Zusammengesetzte Langhantel-Übung aus Umsetzen und Überkopfdrücken für Ganzkörperkraft.',
		},
		instructions: {
			en: [
				'Stand with the bar over the middle of your feet. Bend your hips and knees and grip it just outside your legs, back flat.',
				'Lift the bar close to your body. Once it passes your knees, straighten your hips explosively and shrug.',
				'Bring your elbows quickly under the bar and catch it on the front of your shoulders with slightly bent knees.',
				'Press the bar overhead until your arms are straight.',
				'Lower it to your shoulders, then to the floor with a flat back.',
			],
			de: [
				'Stelle dich so hin, dass die Stange über der Fussmitte ist. Beuge Hüfte und Knie und greife sie knapp ausserhalb der Beine, der Rücken ist flach.',
				'Hebe die Stange nah am Körper. Sobald sie an den Knien vorbei ist, strecke die Hüfte explosiv und ziehe die Schultern hoch.',
				'Bringe die Ellbogen schnell unter die Stange und fange sie mit leicht gebeugten Knien vorn auf den Schultern.',
				'Drücke die Stange über den Kopf, bis die Arme gestreckt sind.',
				'Senke sie zu den Schultern und dann mit flachem Rücken zum Boden.',
			],
		},
	},
	'farmers-walk': {
		overview: {
			en: 'Loaded carry targeting grip strength, core stability, and full-body conditioning.',
			de: 'Trageübung mit Gewichten für Griffkraft, Rumpfstabilität und Ganzkörperkonditionierung.',
		},
		instructions: {
			en: [
				'Hold heavy dumbbells or farmer walk handles at your sides.',
				'Walk with controlled steps for the desired distance or duration.',
				'Keep your core tight and shoulders back.',
			],
			de: [
				'Halte schwere Kurzhanteln oder Farmer\'s-Walk-Griffe an den Seiten.',
				'Gehe mit kontrollierten Schritten für die gewünschte Distanz oder Dauer.',
				'Halte den Rumpf angespannt und die Schultern hinten.',
			],
		},
	},
	'seated-row-towel': {
		overview: {
			en: 'Upper back exercise using a towel for resistance, targeting the lats, traps, and rear delts.',
			de: 'Sitzendes Rudern mit Handtuch für Rücken, Arme und Schultern – kein Gerät nötig.',
		},
		instructions: {
			en: [
				'Hold a towel with both hands at shoulder-width apart, and extend your arms fully in front of you at chest height.',
				'Keeping your back straight and your core engaged, pull the towel towards your body, bending your elbows and squeezing your shoulder blades together.',
				'Hold for a moment at the peak of the movement, then slowly extend your arms back to the starting position.',
				'Repeat this movement for your desired number of repetitions, ensuring to maintain proper form throughout the exercise.',
			],
			de: [
				'Halte ein Handtuch schulterbreit mit beiden Händen, Arme voll gestreckt auf Brusthöhe.',
				'Ziehe das Handtuch mit geradem Rücken und angespanntem Rumpf zum Körper, die Ellbogen gehen nach hinten.',
				'Halte kurz inne und drücke die Schulterblätter zusammen.',
				'Strecke die Arme langsam wieder aus und wiederhole.',
			],
		},
	},
	'pull-up-bent-knee-chairs': {
		overview: {
			en: 'Bodyweight pull-up using two chairs, targeting the lats with a bent-knee modification.',
			de: 'Klimmzug-Alternative zwischen Stühlen für Oberkörperkraft ohne Klimmzugstange.',
		},
		instructions: {
			en: [
				'Stand between the chairs and grip the backs or the seats of the chairs with each hand, ensuring your grip is firm and secure.',
				'Slowly lift your body off the ground by pulling up with your arms and shoulders, bending your knees at a 90-degree angle as you rise.',
				'Hold this position for a few seconds, feeling the tension in your upper body and core muscles.',
				'Gradually lower your body back down to the starting position, keeping your knees bent, then repeat the exercise for the desired number of repetitions.',
			],
			de: [
				'Stelle dich zwischen die Stühle und greife die Lehnen oder Sitzflächen fest.',
				'Ziehe den Körper langsam nach oben, halte die Knie gebeugt und den Rumpf angespannt.',
				'Ziehe dich hoch, bis die Brust auf Höhe der Griffe ist.',
				'Senke den Körper kontrolliert zurück und wiederhole.',
			],
		},
	},
	'inverted-chin-curl-bent-knee-chairs': {
		overview: {
			en: 'Inverted bodyweight curl using two chairs to target the biceps with bent-knee assistance.',
			de: 'Invertierte Zugübung zwischen Stühlen für Arme, Schultern und Rumpf.',
		},
		instructions: {
			en: [
				'Sit down on the floor between the chairs and place your hands on the seat edges, fingers pointing towards your feet, and bend your knees so that your feet are flat on the floor.',
				'Push down on the chairs and lift your body off the ground, keeping your elbows bent and your shoulders down, away from your ears.',
				'Slowly lower your body by bending your elbows until your upper arms are parallel to the floor, keeping your back straight and your core engaged.',
				'Push yourself back up to the starting position by straightening your arms, ensuring to keep your body straight and your core engaged throughout the movement. Repeat this exercise for the desired number of repetitions.',
			],
			de: [
				'Setze dich auf den Boden zwischen die Stühle, platziere die Hände auf den Sitzkanten, Finger zeigen zu den Füssen. Beuge die Knie, Füsse flach auf dem Boden.',
				'Drücke dich mit den Armen hoch und ziehe den Körper nach oben, halte den Rücken gerade und den Rumpf angespannt.',
				'Ziehe dich weiter hoch, bis die Brust auf Höhe der Stühle ist. Halte oben kurz inne.',
				'Senke den Körper langsam und kontrolliert zurück.',
			],
		},
	},
	'self-assisted-inverted-pullover': {
		overview: {
			en: 'Advanced bodyweight movement targeting the lats and core through an inverted pulling pattern.',
			de: 'Dynamische Zugübung für Rücken, Schultern und Arme mit Selbstunterstützung.',
		},
		instructions: {
			en: [
				'With your palms facing away from your body, reach up and grab the bar with a wide grip, keeping your arms fully extended.',
				'Next, engage your core and lift your hips off the ground, pulling your body upwards towards the bar in an inverted position.',
				'As you reach the top of the movement, use your arms to assist in pulling your body up and over the bar, while keeping your legs straight and together.',
				'Slowly lower yourself back down to the starting position, maintaining control throughout the movement to ensure that you\'re using your muscles rather than momentum.',
			],
			de: [
				'Greife die Stange im weiten Griff, Handflächen vom Körper weg, Arme voll gestreckt.',
				'Spanne den Rumpf an und hebe die Hüfte vom Boden, ziehe den Körper nach oben und über die Stange.',
				'Nutze die Beinkraft zur Unterstützung, während du den Körper über die Stange rollst.',
				'Senke den Körper kontrolliert zurück und wiederhole.',
			],
		},
	},
	'lateral-raise-towel': {
		overview: {
			en: 'Shoulder isolation exercise using a towel for resistance to target the lateral deltoids.',
			de: 'Seitheben mit Handtuch für die Schultern, verbessert Schulterstärke und -stabilität.',
		},
		instructions: {
			en: [
				'Keep your arms straight and slowly lift the towel out to your sides until your arms are parallel to the floor, maintaining tension on the towel throughout the movement.',
				'Pause for a moment at the top of the movement, making sure to keep your shoulders down and not hunch them up towards your ears.',
				'Slowly lower the towel back down to the starting position, keeping your arms straight and maintaining the tension on the towel.',
				'Repeat this movement for your desired number of repetitions, ensuring to keep your core engaged and your movements controlled throughout the exercise.',
			],
			de: [
				'Halte die Arme gestreckt und hebe das Handtuch langsam seitlich an, bis die Arme parallel zum Boden sind. Halte dabei Spannung auf dem Handtuch.',
				'Halte oben kurz inne und spüre die Anspannung in den Schultern.',
				'Senke die Arme langsam und kontrolliert zurück.',
				'Wiederhole für die gewünschte Anzahl.',
			],
		},
	},
	'biceps-leg-concentration-curl': {
		overview: {
			en: 'Biceps curl using leg resistance for a bodyweight concentration curl alternative.',
			de: 'Isolierte Bizepsübung, die gezielt den Bizeps und die Unterarme stärkt und definiert.',
		},
		instructions: {
			en: [
				'Position your elbow on the inside of your thigh, close to your knee, with your arm fully extended.',
				'Slowly curl the dumbbell up towards your chest, keeping your elbow stable and ensuring the movement is only happening in your forearm.',
				'Hold the position for a second, feeling the tension in your biceps.',
				'Lower the dumbbell back down to the starting position, making sure to keep the movement controlled. Repeat the exercise for your desired number of repetitions and then switch to the other arm.',
			],
			de: [
				'Stütze den Ellbogen an der Innenseite des Oberschenkels nahe dem Knie ab, der Arm ist vollständig gestreckt.',
				'Curle die Kurzhantel langsam zur Brust, halte den Ellbogen stabil und bewege nur den Unterarm.',
				'Halte die Position oben einen Moment und spüre die Spannung im Bizeps.',
				'Senke die Kurzhantel kontrolliert zurück. Wiederhole für die gewünschte Anzahl und wechsle dann den Arm.',
			],
		},
	},
	'sliding-floor-pulldown-towel': {
		overview: {
			en: 'Bodyweight back exercise using a towel to target the lats, shoulders, and arms on the floor.',
			de: 'Oberkörperzugübung am Boden mit Handtuch für Rücken, Schultern und Rumpf.',
		},
		instructions: {
			en: [
				'Lie down flat on your back on the floor, with your legs extended and your feet shoulder-width apart, holding onto the towel with both hands above your head.',
				'Slowly slide your hands along the towel, pulling it towards your body while raising your torso slightly off the ground, keeping your core engaged throughout the movement.',
				'Hold this position for a few seconds, then slowly lower your torso back to the starting position, sliding your hands back up the towel.',
				'Repeat this exercise for the desired number of repetitions, ensuring to keep your movements controlled and your core engaged throughout.',
			],
			de: [
				'Lege dich flach auf den Rücken, Beine gestreckt, Füsse schulterbreit. Halte das Handtuch mit beiden Händen über dem Kopf.',
				'Gleite mit den Händen am Handtuch entlang und ziehe es zum Körper, während du den Oberkörper leicht anhebst. Rumpf angespannt.',
				'Ziehe weiter, bis die Hände auf Brusthöhe sind und die Schulterblätter zusammengedrückt sind.',
				'Gleite die Hände langsam zurück über den Kopf und wiederhole.',
			],
		},
	},
	'lying-double-legs-biceps-curl-towel': {
		overview: {
			en: 'Bodyweight biceps exercise using a towel and leg resistance while lying on the floor.',
			de: 'Bizepscurl im Liegen mit Handtuch, trainiert Bizeps und Bauchmuskulatur.',
		},
		instructions: {
			en: [
				'Next, extend your arms above your head, keeping the towel taut. Your palms should be facing forward.',
				'Now, pull the towel towards your forehead by bending your elbows, while keeping your upper arms stationary. Ensure your elbows are close to your head and perpendicular to the floor. This is your starting position.',
				'Inhale and slowly lower the towel back to the starting position above your head, while keeping your arms extended and the towel taut.',
				'Exhale as you curl your arms, pulling the towel back towards your forehead. This completes one rep. Repeat the exercise for your desired number of repetitions.',
			],
			de: [
				'Strecke die Arme über den Kopf, Handtuch straff gespannt, Handflächen nach vorn.',
				'Ziehe das Handtuch zur Stirn, indem du die Ellbogen beugst. Die Oberarme bleiben still.',
				'Halte oben kurz inne und spüre die Anspannung im Bizeps.',
				'Strecke die Arme langsam wieder über den Kopf und wiederhole.',
			],
		},
	},
	'lying-double-legs-hammer-curl-towel': {
		overview: {
			en: 'Lying hammer curl using a towel and leg resistance to target the brachioradialis.',
			de: 'Hammercurl im Liegen mit Handtuch für Bizeps, Unterarme und Rumpf.',
		},
		instructions: {
			en: [
				'Bend your knees and lift both legs off the floor, then loop the towel under your feet, holding one end of the towel in each hand.',
				'Keep your elbows close to your body and pull the towel towards your chest, curling your legs up as you do so, similar to a hammer curl with your legs.',
				'Pause for a moment at the top of the movement, then slowly lower your legs back down to the starting position, keeping tension in the towel.',
				'Repeat this exercise for the desired number of repetitions, ensuring to maintain proper form throughout.',
			],
			de: [
				'Beuge die Knie, hebe beide Beine vom Boden und lege das Handtuch unter die Füsse. Halte je ein Ende in jeder Hand.',
				'Halte die Ellbogen nah am Körper und ziehe das Handtuch Richtung Schultern, indem du die Ellbogen beugst.',
				'Halte oben kurz und spüre die Anspannung im Bizeps.',
				'Strecke die Arme kontrolliert zurück und wiederhole.',
			],
		},
	},
	'two-legs-hammer-curl-towel': {
		overview: {
			en: 'Bodyweight forearm exercise using a towel and leg resistance with a neutral hammer grip.',
			de: 'Hammercurl mit Handtuch für Bizeps, Unterarme und Griffkraft.',
		},
		instructions: {
			en: [
				'Place a dumbbell or any weighted object in the center of the towel and hold it securely.',
				'Keeping your elbows close to your body, slowly lift the weighted towel towards your chest by bending your elbows.',
				'Once your hands reach chest level, pause for a moment, then slowly lower the towel back down to the starting position.',
				'Repeat this motion for your desired number of repetitions, ensuring to maintain control and proper form throughout the exercise.',
			],
			de: [
				'Lege eine Kurzhantel oder ein Gewicht in die Mitte des Handtuchs und halte es sicher.',
				'Halte die Ellbogen nah am Körper und hebe das Handtuch durch Beugen der Ellbogen zur Brust.',
				'Halte oben kurz und drücke den Bizeps an.',
				'Senke das Handtuch kontrolliert zurück und wiederhole.',
			],
		},
	},
	'two-legs-reverse-biceps-curl-towel': {
		overview: {
			en: 'Reverse biceps curl using a towel and leg resistance for bodyweight arm training.',
			de: 'Reverse-Bizepscurl mit Handtuch für Bizeps, Unterarme und Griffkraft.',
		},
		instructions: {
			en: [
				'Extend your arms fully in front of you at chest level, making sure the towel is taut between your hands.',
				'Slowly curl your arms towards your chest while keeping your elbows stationary, pulling the towel as if you were trying to bend it in half, this will engage your biceps.',
				'Hold this position for a few seconds to maximize muscle contraction, then slowly extend your arms back to the starting position.',
				'Repeat this movement for the desired amount of repetitions, ensuring to keep the towel taut and your movements controlled throughout the exercise.',
			],
			de: [
				'Strecke die Arme auf Brusthöhe voll aus, Handtuch straff zwischen den Händen.',
				'Curle die Arme langsam zur Brust, Ellbogen bleiben still, ziehe das Handtuch zum Körper.',
				'Halte oben kurz und spanne den Bizeps an.',
				'Strecke die Arme kontrolliert zurück und wiederhole.',
			],
		},
	},
	'elbow-flexion-articulations': {
		overview: {
			en: 'Joint mobility exercise for the elbow, improving range of motion and arm function.',
			de: 'Mobilitätsübung zur Verbesserung der Ellbogenbeweglichkeit und Muskelkraft.',
		},
		instructions: {
			en: [
				'Slowly bend your elbow, bringing your hand towards your shoulder while keeping your upper arm still.',
				'Hold this position for a few seconds to feel the stretch in your bicep muscle.',
				'Slowly straighten your elbow, lowering your hand back to the starting position.',
				'Repeat this movement for the desired number of repetitions, then switch to the other arm.',
			],
			de: [
				'Beuge den Ellbogen langsam und bringe die Hand zur Schulter, der Oberarm bleibt still.',
				'Halte die Position einige Sekunden und spüre die Dehnung im Bizeps.',
				'Strecke den Ellbogen langsam wieder und kehre in die Ausgangsposition zurück.',
				'Wiederhole für die gewünschte Anzahl und wechsle dann den Arm.',
			],
		},
	},
	'feet-ankles-side-to-side-stretch': {
		overview: {
			en: 'Ankle mobility exercise using lateral movements to improve foot flexibility and stability.',
			de: 'Seitliche Fuss- und Sprunggelenkdehnung zur Verbesserung der Beweglichkeit.',
		},
		instructions: {
			en: [
				'Then, flex your feet and ankles, pointing your toes towards your body.',
				'Slowly move your feet and ankles side to side, keeping your legs straight and stationary.',
				'Ensure you\'re moving from your ankles, not your hips or knees.',
				'Continue this motion for about 30 seconds to a minute, then rest and repeat as desired.',
			],
			de: [
				'Ziehe die Füsse und Sprunggelenke an und richte die Zehen zum Körper.',
				'Bewege Füsse und Sprunggelenke langsam von Seite zu Seite, die Beine bleiben gerade und still.',
				'Achte darauf, dass die Bewegung aus den Sprunggelenken kommt, nicht aus Hüfte oder Knie.',
				'Führe die Bewegung 30 Sekunden bis eine Minute fort, dann Pause und wiederholen.',
			],
		},
	},
	'cable-seated-neck-flexion': {
		overview: {
			en: 'Cable exercise targeting the front neck muscles to build neck flexion strength.',
			de: 'Kraftübung für die Nackenmuskulatur, verbessert Nackenstärke und -flexibilität.',
		},
		instructions: {
			en: [
				'Sit on the bench of the cable machine, facing away from the pulley, and place the rope handle behind your head, holding each end with your hands.',
				'With your back straight and your eyes looking forward, slowly flex your neck forward, bringing your chin towards your chest while resisting the pull of the cable.',
				'Pause for a moment when your chin is near your chest, then slowly return to the starting position, maintaining control and resisting the pull of the cable.',
				'Repeat this motion for the desired number of repetitions, making sure to keep your movements slow and controlled throughout the exercise.',
			],
			de: [
				'Setze dich mit dem Rücken zum Kabelzug auf die Bank, lege den Seilgriff hinter den Kopf und halte jedes Ende mit einer Hand.',
				'Halte den Rücken gerade und beuge den Nacken langsam nach vorn, Kinn Richtung Brust, während du dem Zug des Kabels widerstehst.',
				'Halte kurz inne, wenn das Kinn nahe der Brust ist, und kehre dann kontrolliert in die Ausgangsposition zurück.',
				'Wiederhole für die gewünschte Anzahl und halte die Bewegungen langsam und kontrolliert.',
			],
		},
	},
	'cable-seated-neck-extension': {
		overview: {
			en: 'Cable exercise targeting the posterior neck muscles to build neck strength and improve posture.',
			de: 'Gezielte Kräftigung der hinteren Nackenmuskulatur zur Verbesserung der Haltung.',
		},
		instructions: {
			en: [
				'Sit on a bench with your back to the cable machine, holding the ends of the rope handle in each hand, and position your hands at the base of your neck.',
				'Keep your back straight and your head facing forward, then slowly extend your neck backward, pulling the rope upward until you feel a stretch in your neck muscles.',
				'Pause for a moment at the top of the extension, then slowly return to the starting position, making sure to maintain control throughout the movement.',
				'Repeat this exercise for your desired number of repetitions, ensuring you keep your movements slow and controlled to avoid injury.',
			],
			de: [
				'Setze dich mit dem Rücken zum Kabelzug auf eine Bank, halte die Seilgriff-Enden in jeder Hand und positioniere die Hände am Hinterkopf.',
				'Halte den Rücken gerade und den Kopf nach vorn gerichtet, dann strecke den Nacken langsam nach hinten und ziehe das Seil nach oben, bis du eine Dehnung spürst.',
				'Halte oben kurz inne und kehre dann kontrolliert in die Ausgangsposition zurück.',
				'Wiederhole für die gewünschte Anzahl und halte die Bewegungen langsam und kontrolliert.',
			],
		},
	},
};
