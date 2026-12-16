/**
 * German translations for ExerciseDB-only exercises.
 * Keyed by internal slug (from exercisedb-map.ts).
 */
export const edbTranslationsDe: Record<string, { name: string; instructions: string[]; overview?: string }> = {
	// ── Batch 1 (1–35) ────────────────────────────────────────────────
	'alternate-lying-floor-leg-raise': {
		name: 'Abwechselndes Beinheben liegend',
		overview: 'Beinheben im Liegen, ein Bein nach dem anderen. Trainiert Bauch und Hüftbeuger und ist leichter als mit beiden Beinen.',
		instructions: [
			'Lege dich auf den Rücken, die Beine gestreckt, die Arme neben dem Körper. Drücke den unteren Rücken in den Boden.',
			'Hebe ein Bein gestreckt, bis es senkrecht nach oben zeigt.',
			'Halte kurz und senke es langsam ab. Das andere Bein bleibt am Boden.',
			'Wechsle das Bein bei jeder Wiederholung.',
		],
	},
	'alternate-punching': {
		name: 'Abwechselndes Schlagen',
		overview: 'Gerade Schläge im schnellen Wechsel links und rechts, ohne Gerät. Treibt den Puls hoch und trainiert Schultern, Arme und Rumpf.',
		instructions: [
			'Stelle dich schulterbreit hin, die Knie locker, die Fäuste am Kinn, die Ellbogen nah am Körper.',
			'Schlage mit dem rechten Arm gerade nach vorn und drehe die Faust, sodass die Handfläche am Ende zum Boden zeigt.',
			'Ziehe ihn gerade zum Kinn zurück, während der linke Arm schlägt.',
			'Wechsle in gleichmässigem Rhythmus ab. Strecke die Ellbogen nicht ganz durch.',
		],
	},
	'ankle-dorsal-flexion-articulations': {
		name: 'Fussspitze heben (Dorsalflexion)',
		overview: 'Anheben der Fussspitze bei stehender Ferse. Trainiert den Schienbeinmuskel und hält das Sprunggelenk beweglich.',
		instructions: [
			'Stehe aufrecht und halte dich bei Bedarf fest. Es geht auch im Sitzen.',
			'Hebe die Fussspitze so hoch wie möglich. Die Ferse bleibt am Boden.',
			'Halte einige Sekunden und senke sie langsam ab.',
			'Wiederhole 10–15 Mal und wechsle dann den Fuss.',
		],
	},
	'ankle-plantar-flexion-articulations': {
		name: 'Fersenheben (Plantarflexion)',
		overview: 'Anheben beider Fersen ohne Gewicht. Kräftigt die Waden und hält die Sprunggelenke beweglich.',
		instructions: [
			'Stelle die Füsse hüftbreit auf. Halte dich bei Bedarf an einem Stuhl oder einer Wand fest.',
			'Hebe beide Fersen langsam so hoch wie möglich. Die Fussballen bleiben am Boden.',
			'Halte einen Moment und spüre, wie sich die Waden anspannen.',
			'Senke die Fersen langsam ab und wiederhole.',
		],
	},
	'arnold-press': {
		name: 'Arnold Press (Kurzhantel)',
		overview: 'Schulterdrücken, bei dem sich die Handflächen von innen nach vorn drehen. Trainiert vordere und seitliche Schultern und den Trizeps.',
		instructions: [
			'Sitze oder stehe und halte die Kurzhanteln vor den Schultern, die Handflächen zeigen zu dir, die Ellbogen sind vor dem Körper.',
			'Drücke die Kurzhanteln nach oben und drehe die Handflächen dabei nach aussen.',
			'Oben sind die Arme gestreckt und die Handflächen zeigen nach vorn.',
			'Senke sie langsam ab und drehe die Handflächen wieder zu dir.',
		],
	},
	'assault-bike-run': {
		name: 'Assault Bike',
		overview: 'Hochintensives Ganzkörper-Ausdauertraining, das Ober- und Unterkörper gleichzeitig beansprucht.',
		instructions: [
			'Stelle den Sattel so ein, dass das Knie am tiefsten Punkt noch leicht gebeugt ist. Setze dich aufrecht hin und greife die Griffe.',
			'Tritt in lockerem Tempo an und schiebe und ziehe die Griffe im selben Rhythmus.',
			'Steigere das Tempo allmählich. Je stärker du drückst, desto grösser wird der Widerstand.',
			'Werde am Ende allmählich langsamer.',
		],
	},
	'back-pec-stretch': {
		name: 'Rücken-Brust-Dehnung',
		overview: 'Dehnung für Brust und vordere Schultern, die Hände sind hinter dem Rücken verschränkt. Gut nach langem Sitzen.',
		instructions: [
			'Strecke die Arme hinter dem Rücken aus und verschränke die Finger.',
			'Hebe die Arme langsam an, während du die Brust rausstreckst und das Kinn oben hältst, bis du eine Dehnung in Schultern und Brust spürst.',
			'Halte diese Position etwa 20–30 Sekunden und atme tief und gleichmässig.',
			'Senke die Arme langsam wieder ab und entspanne, bevor du die Dehnung wiederholst.',
		],
	},
	'barbell-standing-calf-raise': {
		name: 'Wadenheben stehend (Langhantel)',
		overview: 'Kraftübung für die Wadenmuskulatur, verbessert Kraft, Balance und Muskeldefinition im Unterschenkel.',
		instructions: [
			'Stelle dich mit der Langhantel auf dem oberen Rücken und den Fussballen auf eine Stufe oder Hantelscheibe, die Knie gestreckt.',
			'Senke die Fersen langsam unter die Kante, bis du eine Dehnung in den Waden spürst.',
			'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
		],
	},
	'bench-dip-on-floor': {
		name: 'Dips an der Bank',
		overview: 'Dips mit den Händen auf einer Bank oder einem Stuhl hinter dem Körper, trainiert den Trizeps.',
		instructions: [
			'Setze dich auf die Kante einer Bank oder eines stabilen Stuhls und stütze die Hände schulterbreit neben der Hüfte auf.',
			'Strecke die Beine nach vorn und rutsche nach vorn, sodass der Rücken knapp vor der Kante ist. Mit gebeugten Knien wird es leichter.',
			'Senke den Körper durch Beugen der Ellbogen auf etwa 90 Grad, der Rücken bleibt nah an der Bank.',
			'Drücke dich zurück nach oben, bis die Arme gestreckt sind.',
		],
	},
	'biceps-leg-concentration-curl': {
		name: 'Konzentrationscurl mit Beinwiderstand',
		overview: 'Isolierte Bizepsübung, die gezielt den Bizeps und die Unterarme stärkt und definiert.',
		instructions: [
			'Stütze den Ellbogen an der Innenseite des Oberschenkels nahe dem Knie ab, der Arm ist vollständig gestreckt.',
			'Curle die Kurzhantel langsam zur Brust, halte den Ellbogen stabil und bewege nur den Unterarm.',
			'Halte die Position oben einen Moment und spüre die Spannung im Bizeps.',
			'Senke die Kurzhantel kontrolliert zurück. Wiederhole für die gewünschte Anzahl und wechsle dann den Arm.',
		],
	},
	'bodyweight-single-leg-deadlift': {
		name: 'Einbeiniges Kreuzheben',
		overview: 'Trainiert hintere Oberschenkel, Gesäss und Rumpf und verbessert Gleichgewicht und einseitige Kraft.',
		instructions: [
			'Stelle dich auf ein Bein, das Knie leicht gebeugt.',
			'Beuge dich mit geradem Rücken aus der Hüfte nach vorn, das freie Bein hebt sich hinten in einer Linie mit dem Oberkörper. Die Hüfte dreht sich nicht auf.',
			'Gehe so tief, bis der Oberkörper parallel zum Boden ist, oder so weit es mit geradem Rücken geht.',
			'Komm langsam wieder hoch. Mache alle Wiederholungen und wechsle dann das Bein.',
		],
	},
	'bridge-pose-setu-bandhasana': {
		name: 'Brücke (Setu Bandhasana)',
		overview: 'Yoga-Rückbeuge, die Brust und Wirbelsäule dehnt und Gesäss und Oberschenkel kräftigt.',
		instructions: [
			'Lege dich auf den Rücken, die Knie gebeugt, die Füsse hüftbreit und nah am Gesäss, die Arme neben dem Körper.',
			'Drücke Füsse, Arme und Schultern in den Boden und hebe die Hüfte.',
			'Halte die Oberschenkel parallel und die Knie über den Fersen.',
			'Halte einige Atemzüge und senke den Rücken dann langsam zum Boden.',
		],
	},
	'burpee': {
		name: 'Burpee',
		overview: 'Kniebeuge, Liegestütz und Sprung in einer fliessenden Bewegung. Fordert den ganzen Körper und treibt den Puls schnell hoch.',
		instructions: [
			'Stelle dich schulterbreit hin. Gehe in die Hocke und setze die Hände vor den Füssen auf den Boden.',
			'Springe oder gehe mit den Füssen nach hinten, bis der Körper eine gerade Linie bildet.',
			'Mache einen Liegestütz.',
			'Springe mit den Füssen zu den Händen, lande auf dem ganzen Fuss und springe dann mit den Armen über dem Kopf hoch.',
		],
	},
	'butt-kicks': {
		name: 'Anfersen',
		overview: 'Dynamische Aufwärmübung, die die hintere Oberschenkelmuskulatur aktiviert und die Herzfrequenz steigert.',
		instructions: [
			'Jogge auf der Stelle und hebe die Fersen so hoch wie möglich – versuche, mit den Fersen das Gesäss zu berühren.',
			'Halte den Oberkörper so ruhig wie möglich, Hände auf Hüfthöhe, und schwinge sie im Rhythmus der Beine.',
			'Achte darauf, dass die Knie nach unten zeigen und nicht nach vorn.',
			'Führe die Übung für eine bestimmte Dauer durch, je nach Fitnesslevel etwa 30 Sekunden bis eine Minute.',
		],
	},
	'butterfly-yoga-pose': {
		name: 'Schmetterlingssitz (Baddha Konasana)',
		overview: 'Yoga-Haltung im Sitzen, die Hüfte und Leiste öffnet und die Innenseiten der Oberschenkel dehnt.',
		instructions: [
			'Beuge die Knie, bringe die Fusssohlen zusammen und ziehe die Fersen so nah wie möglich an den Körper. Die Beine bilden eine Rautenform.',
			'Halte die Füsse oder Knöchel fest, die Ellbogen leicht gebeugt und Richtung Knie gerichtet.',
			'Atme tief ein, und drücke beim Ausatmen die Knie zum Boden – das dehnt die Innenseite der Oberschenkel und die Hüfte.',
			'Halte die Position 3–5 Atemzüge lang oder so lange es angenehm ist, dann löse die Beine und kehre in die Ausgangsposition zurück.',
		],
	},
	'cable-seated-neck-extension': {
		name: 'Nackenstreckung sitzend (Kabelzug)',
		overview: 'Gezielte Kräftigung der hinteren Nackenmuskulatur zur Verbesserung der Haltung.',
		instructions: [
			'Setze dich mit dem Rücken zum Kabelzug auf eine Bank, halte die Seilgriff-Enden in jeder Hand und positioniere die Hände am Hinterkopf.',
			'Halte den Rücken gerade und den Kopf nach vorn gerichtet, dann strecke den Nacken langsam nach hinten und ziehe das Seil nach oben, bis du eine Dehnung spürst.',
			'Halte oben kurz inne und kehre dann kontrolliert in die Ausgangsposition zurück.',
			'Wiederhole für die gewünschte Anzahl und halte die Bewegungen langsam und kontrolliert.',
		],
	},
	'cable-seated-neck-flexion': {
		name: 'Nackenbeugung sitzend (Kabelzug)',
		overview: 'Kraftübung für die Nackenmuskulatur, verbessert Nackenstärke und -flexibilität.',
		instructions: [
			'Setze dich mit dem Rücken zum Kabelzug auf die Bank, lege den Seilgriff hinter den Kopf und halte jedes Ende mit einer Hand.',
			'Halte den Rücken gerade und beuge den Nacken langsam nach vorn, Kinn Richtung Brust, während du dem Zug des Kabels widerstehst.',
			'Halte kurz inne, wenn das Kinn nahe der Brust ist, und kehre dann kontrolliert in die Ausgangsposition zurück.',
			'Wiederhole für die gewünschte Anzahl und halte die Bewegungen langsam und kontrolliert.',
		],
	},
	'calf-stretch-rope': {
		name: 'Wadendehnung mit Seil',
		overview: 'Wadendehnung mit Seil oder Widerstandsband zur Verbesserung der Flexibilität und Vorbeugung von Verletzungen.',
		instructions: [
			'Setze dich mit einem gestreckten Bein auf den Boden. Lege ein Seil, einen Gurt oder ein Handtuch um den Fussballen und halte beide Enden.',
			'Ziehe sanft, bis die Zehen zu dir kommen und du eine Dehnung in der Wade spürst. Das Knie bleibt gestreckt.',
			'Halte 20–30 Sekunden.',
			'Löse die Spannung, wiederhole 2–3 Mal und wechsle dann das Bein.',
		],
	},
	'calf-stretch-wall': {
		name: 'Wadendehnung an der Wand',
		overview: 'Einfache Wadendehnung an der Wand zur Verbesserung der Flexibilität und Vorbeugung von Unterschenkelverletzungen.',
		instructions: [
			'Stelle einen Fuss nach vorn (Knie gebeugt) und den anderen nach hinten, gestreckt und flach auf dem Boden.',
			'Lehne dich langsam zur Wand, das hintere Bein bleibt gestreckt, die Ferse am Boden, der Fuss zeigt geradeaus.',
			'Halte die Dehnung etwa 30 Sekunden und spüre die Dehnung in der Wade des hinteren Beins.',
			'Wechsle dann die Beine und wiederhole.',
		],
	},
	'calves-stretch': {
		name: 'Wadendehnung',
		overview: 'Dehnt Gastrocnemius und Soleus, ideal für Sportler und alle, die viel auf den Beinen sind.',
		instructions: [
			'Stelle dich in Schrittstellung, der rechte Fuss ist hinten.',
			'Beuge langsam das linke Knie, das rechte Knie bleibt gestreckt und die rechte Ferse am Boden.',
			'Rücken gerade, Hüfte nach vorn, Füsse zeigen geradeaus, bis du die Dehnung in der rechten Wade spürst.',
			'Halte 20–30 Sekunden und wechsle dann die Seite. Wiederhole 2–3 Mal pro Seite.',
		],
	},
	'chin-ups-neutral': {
		name: 'Klimmzug (Neutralgriff)',
		overview: 'Klimmzug an parallelen Griffen, die Handflächen zeigen zueinander. Trainiert Rücken und Bizeps und schont Handgelenke und Schultern.',
		instructions: [
			'Hänge dich mit gestreckten Armen an zwei parallele Griffe, die Handflächen zeigen zueinander.',
			'Ziehe dich mit gehobener Brust und den Ellbogen nah am Körper hoch, bis das Kinn über den Griffen ist.',
			'Halte kurz inne und senke dich dann langsam ab, bis die Arme gestreckt sind.',
		],
	},
	'circles-arm': {
		name: 'Armkreisen',
		overview: 'Einfache Übung für Schultern und Arme, verbessert Beweglichkeit und Oberkörperflexibilität.',
		instructions: [
			'Stehe aufrecht und strecke beide Arme auf Schulterhöhe zur Seite.',
			'Kreise langsam mit gestreckten Armen, beginne klein und vergrössere die Kreise allmählich.',
			'Wechsle nach etwa 30 Sekunden die Richtung.',
			'Senke die Arme, mache eine Pause und wiederhole für die gewünschte Anzahl Sätze.',
			'Varianten: nur ein Arm mit grossen Kreisen, oder beide Arme um eine halbe Drehung versetzt.',
		],
	},
	'circles-knee-stretch': {
		name: 'Kniekreisen mit angehobenem Bein',
		overview: 'Mobilitätsübung für die Hüfte: Du stehst auf einem Bein und zeichnest mit dem anderen, angehobenen Knie Kreise.',
		instructions: [
			'Stehe auf dem linken Bein und halte dich bei Bedarf fest. Hebe das rechte Knie auf Hüfthöhe oder höher, der Rücken ist gerade.',
			'Zeichne mit dem Knie kleine Kreise in die Luft. Die Bewegung kommt aus der Hüfte.',
			'Wechsle nach 10–15 Sekunden die Richtung.',
			'Senke das Bein ab und wiederhole auf der anderen Seite.',
		],
	},
	'clap-push-up': {
		name: 'Liegestütz mit Klatschen',
		overview: 'Plyometrische Liegestütz-Variante, die Oberkörperkraft und Explosivkraft verbessert.',
		instructions: [
			'Beginne in der Liegestützposition, die Hände etwas breiter als schulterbreit, der Körper in einer Linie.',
			'Senke die Brust bis knapp über den Boden.',
			'Drücke dich so kräftig ab, dass die Hände den Boden verlassen, und klatsche unter der Brust.',
			'Lande weich mit gebeugten Ellbogen auf beiden Händen und gehe direkt in die nächste Wiederholung.',
		],
	},
	'close-grip-push-up': {
		name: 'Enger Liegestütz',
		overview: 'Liegestütz mit schulterbreiten Händen und den Ellbogen am Körper. Verlagert die Arbeit von der Brust auf den Trizeps.',
		instructions: [
			'Beginne in der Liegestützposition, die Hände direkt unter den Schultern, der Körper von Kopf bis Fersen in einer Linie.',
			'Senke den Körper mit den Ellbogen nah an den Seiten, bis die Brust knapp über dem Boden ist.',
			'Drücke dich hoch, bis die Arme gestreckt sind. Der Rumpf bleibt angespannt.',
		],
	},
	'cobra-push-up': {
		name: 'Cobra-Liegestütz',
		overview: 'Hochdrücken aus der Bauchlage, die Hüfte bleibt am Boden. Trainiert Brust und Trizeps und dehnt den Bauch.',
		instructions: [
			'Lege dich auf den Bauch, die Beine gestreckt, die Hände neben der Brust.',
			'Drücke die Brust hoch und strecke die Arme so weit, wie die Hüfte am Boden bleibt. Ziehe die Schultern nicht zu den Ohren.',
			'Halte einen Moment.',
			'Senke die Brust langsam bis knapp über den Boden und wiederhole. Höre auf, wenn der untere Rücken schmerzt.',
		],
	},
	'commando-pull-up': {
		name: 'Commando-Klimmzug',
		overview: 'Klimmzug längs zur Stange, eine Hand vor der anderen; der Kopf geht abwechselnd links und rechts an der Stange vorbei. Trainiert Latissimus und Bizeps.',
		instructions: [
			'Stelle dich so unter die Stange, dass du an ihr entlang schaust. Greife sie mit einer Hand direkt vor der anderen, die Handflächen zueinander.',
			'Hänge mit gestreckten Armen und ziehe dich hoch, bis eine Schulter an der Stange ist, der Kopf daneben.',
			'Senke dich kontrolliert und ohne Schwung ab.',
			'Ziehe dich zur anderen Seite der Stange hoch. Tausche die Hände nach jedem Satz.',
		],
	},
	'cow-stretch': {
		name: 'Kuh-Dehnung (Cat-Cow)',
		overview: 'Langsamer Wechsel zwischen Hohlkreuz und rundem Rücken im Vierfüsslerstand. Lockert die Wirbelsäule und löst Verspannungen im Rücken.',
		instructions: [
			'Atme langsam ein und lasse dabei den Bauch Richtung Matte sinken, hebe Kinn und Brust an und schaue zur Decke – das ist die „Kuh"-Position.',
			'Halte die Position einige Sekunden und halte die Schultern von den Ohren fern, um Verspannungen zu vermeiden.',
			'Kehre beim Ausatmen in die neutrale Vierfüsslerposition zurück.',
			'Wiederhole die Übung für mehrere Runden und stimme die Bewegungen mit der Atmung ab.',
		],
	},

	// ── Batch 2 (36–70) ────────────────────────────────────────────────
	'cross-body-hammer-curl': {
		name: 'Cross-Body-Hammercurl (Kurzhantel)',
		overview: 'Curl quer vor dem Körper zur gegenüberliegenden Schulter, der Daumen zeigt nach oben. Trainiert den Oberarmspeichenmuskel und den Bizeps.',
		instructions: [
			'Stehe mit je einer Kurzhantel an den Seiten, die Handflächen zeigen zum Körper.',
			'Hebe eine Kurzhantel vor dem Körper zur gegenüberliegenden Schulter. Die Handfläche zeigt zum Oberkörper, der Oberarm bleibt still.',
			'Halte kurz und senke sie dann langsam ab.',
			'Wechsle die Arme ab oder mache zuerst alle Wiederholungen auf einer Seite.',
		],
	},
	'decline-push-up': {
		name: 'Decline-Liegestütz',
		overview: 'Liegestütz mit den Füssen auf einer Bank oder Stufe. Schwerer als am Boden, mit mehr Arbeit für obere Brust und vordere Schultern.',
		instructions: [
			'Setze die Hände etwas breiter als schulterbreit auf den Boden und die Zehen auf eine Bank oder Stufe. Der Körper bildet eine gerade Linie.',
			'Senke dich, bis die Brust knapp über dem Boden ist.',
			'Drücke dich hoch, bis die Arme gestreckt sind. Die Hüfte hängt nicht durch.',
		],
	},
	'diamond-push-up': {
		name: 'Diamant-Liegestütz',
		overview: 'Liegestütz mit eng in Diamantform gesetzten Händen, betont den Trizeps.',
		instructions: [
			'Beginne in der Liegestützposition, die Hände unter der Brust, Daumen und Zeigefinger bilden eine Diamantform.',
			'Atme ein und senke den Körper mit geradem Rücken und angespanntem Rumpf, bis die Brust knapp über dem Boden ist.',
			'Halte die Ellbogen nah am Körper.',
			'Atme aus und drücke dich zurück nach oben, der Körper bleibt in einer Linie.',
		],
	},
	'donkey-calf-raise': {
		name: 'Wadenheben vorgebeugt (Donkey Calf Raise)',
		overview: 'Wadenheben mit nach vorn gebeugtem Oberkörper. Trainiert die Waden unter starker Dehnung.',
		instructions: [
			'Stelle dich mit den Fussballen auf eine Stufe. Beuge dich aus der Hüfte nach vorn und stütze Hände oder Unterarme auf eine Bank.',
			'Senke die Fersen langsam unter die Kante, bis du eine Dehnung in den Waden spürst.',
			'Drücke dich so hoch wie möglich auf die Zehenspitzen. Die Knie bleiben gestreckt.',
			'Senke dich langsam ab und wiederhole.',
		],
	},
	'downward-facing-dog': {
		name: 'Herabschauender Hund',
		overview: 'Yoga-Haltung in Form eines umgekehrten V. Dehnt hintere Oberschenkel, Waden und Schultern und kräftigt Arme und Rumpf.',
		instructions: [
			'Beginne im Vierfüsslerstand, die Hände unter den Schultern, die Finger gespreizt.',
			'Stelle die Zehen auf, schiebe die Hüfte nach hinten oben und strecke die Beine. Der Körper bildet ein umgekehrtes V.',
			'Halte den Rücken flach und den Kopf zwischen den Armen. Drücke die Fersen Richtung Boden. Beuge die Knie etwas, wenn der Rücken rund wird.',
			'Halte einige Atemzüge und kehre dann in den Vierfüsslerstand zurück.',
		],
	},
	'dumbbell-burpee': {
		name: 'Burpee (Kurzhantel)',
		overview: 'Burpee mit den Händen auf zwei Kurzhanteln, die am Ende über den Kopf gehen. Fordert Beine, Schultern und Rumpf und treibt den Puls hoch.',
		instructions: [
			'Stehe mit einer Kurzhantel in jeder Hand. Gehe in die Hocke und setze sie vor den Füssen auf den Boden.',
			'Lass die Hände auf den Kurzhanteln und springe mit den Füssen nach hinten, bis der Körper eine gerade Linie bildet.',
			'Springe mit den Füssen zurück zu den Händen.',
			'Stehe mit flachem Rücken auf, bringe die Kurzhanteln zu den Schultern und drücke sie über den Kopf. Senke sie an die Seiten.',
		],
	},
	'dumbbell-clean-and-press': {
		name: 'Umsetzen und Drücken (Kurzhantel)',
		overview: 'Verbundübung für Schultern, Rücken, Hüfte und Beine – trainiert Ganzkörperkraft und Explosivität.',
		instructions: [
			'Stelle dich hüftbreit hin, in jeder Hand eine Kurzhantel an den Seiten.',
			'Beuge Hüfte und Knie leicht, strecke sie explosiv und bringe die Kurzhanteln nah am Körper zu den Schultern.',
			'Drücke die Kurzhanteln über den Kopf, bis die Arme gestreckt sind. Geh nicht ins Hohlkreuz.',
			'Senke sie zu den Schultern und dann an die Seiten.',
		],
	},
	'dumbbell-decline-one-arm-hammer-press': {
		name: 'Einarmiges Negativ-Bankdrücken im Neutralgriff (Kurzhantel)',
		overview: 'Einarmige Brustübung im Hammergriff auf der Negativ-Schrägbank für die untere Brust und Trizeps.',
		instructions: [
			'Lege dich auf eine Negativbank, die Beine sind gesichert. Halte eine Kurzhantel mit gestrecktem Arm über der Brust, die Handfläche zeigt nach innen.',
			'Senke sie langsam neben die Brust, der Ellbogen bleibt nah am Körper.',
			'Drücke sie hoch, bis der Arm fast gestreckt ist. Der Oberkörper dreht sich nicht mit.',
			'Mache alle Wiederholungen und wechsle dann den Arm.',
		],
	},
	'dumbbell-incline-one-arm-hammer-press': {
		name: 'Einarmiges Schrägbankdrücken im Neutralgriff (Kurzhantel)',
		overview: 'Schrägbankdrücken mit einer Kurzhantel, die Handfläche zeigt nach innen. Trainiert obere Brust, vordere Schulter und Trizeps einseitig.',
		instructions: [
			'Stelle die Bank auf 30–45 Grad und lehne dich zurück. Halte eine Kurzhantel mit gestrecktem Arm über der Schulter, die Handfläche zeigt nach innen.',
			'Senke sie langsam neben die obere Brust, bis der Ellbogen etwa 90 Grad gebeugt ist.',
			'Drücke sie wieder hoch. Der Oberkörper dreht sich nicht mit.',
			'Mache alle Wiederholungen und wechsle dann den Arm.',
		],
	},
	'dumbbell-jumping-squat': {
		name: 'Sprungkniebeuge (Kurzhantel)',
		overview: 'Explosive Kniebeuge mit Kurzhanteln, die Unterkörperkraft, Schnelligkeit und Ausdauer kombiniert.',
		instructions: [
			'Stelle dich schulterbreit hin, in jeder Hand eine leichte Kurzhantel an den Seiten.',
			'Gehe in die Hocke, bis die Oberschenkel etwa parallel zum Boden sind, die Brust bleibt oben.',
			'Springe explosiv hoch; die Kurzhanteln schwingen bis zu den Schultern.',
			'Lande weich auf den Fussballen und gehe direkt in die nächste Kniebeuge.',
		],
	},
	'dumbbell-side-bend': {
		name: 'Seitneigung (Kurzhantel)',
		overview: 'Seitbeuge im Stehen mit einer Kurzhantel für die schrägen Bauchmuskeln.',
		instructions: [
			'Stelle dich schulterbreit hin, eine Kurzhantel in einer Hand, die andere Hand an der Taille.',
			'Neige den Oberkörper zur Seite der Kurzhantel, so weit es angenehm ist. Weiche nicht nach vorn oder hinten aus.',
			'Richte dich mit den seitlichen Bauchmuskeln wieder auf.',
			'Mache alle Wiederholungen und wechsle dann die Seite.',
		],
	},
	'dumbbell-single-leg-calf-raise': {
		name: 'Einbeiniges Wadenheben (Kurzhantel)',
		overview: 'Einbeinige Wadenübung mit Kurzhantel für Balance, Kraft und Muskeldefinition.',
		instructions: [
			'Stelle dich auf den rechten Fuss, eine Kurzhantel in der rechten Hand. Halte dich mit der linken fest.',
			'Hebe die rechte Ferse langsam so hoch wie möglich.',
			'Halte oben kurz inne und senke sie dann langsam ab.',
			'Mache alle Wiederholungen und wechsle dann die Seite.',
		],
	},
	'dumbbell-stiff-leg-deadlift': {
		name: 'Gestrecktes Kreuzheben (Kurzhantel)',
		overview: 'Trainiert hintere Oberschenkel, Gesäss und unteren Rücken – fördert Kraft und Rumpfstabilität.',
		instructions: [
			'Stehe mit je einer Kurzhantel vor den Oberschenkeln, Beine gestreckt oder leicht gebeugt.',
			'Beuge dich in der Hüfte und senke die Kurzhanteln nah am Körper, bis du eine Dehnung in den hinteren Oberschenkeln spürst. Rücken gerade, Brust oben.',
			'Halte am tiefsten Punkt kurz inne.',
			'Drücke die Hüfte nach vorn und richte den Oberkörper wieder auf.',
		],
	},
	'elbow-flexion-articulations': {
		name: 'Ellbogenbeugung',
		overview: 'Mobilitätsübung zur Verbesserung der Ellbogenbeweglichkeit und Muskelkraft.',
		instructions: [
			'Beuge den Ellbogen langsam und bringe die Hand zur Schulter, der Oberarm bleibt still.',
			'Halte die Position einige Sekunden und spüre die Dehnung im Bizeps.',
			'Strecke den Ellbogen langsam wieder und kehre in die Ausgangsposition zurück.',
			'Wiederhole für die gewünschte Anzahl und wechsle dann den Arm.',
		],
	},
	'elbow-flexor-stretch': {
		name: 'Ellbogenbeuger-Dehnung',
		overview: 'Dehnung für die Innenseite des Unterarms. Gut nach Krafttraining, Klettern oder langem Tippen.',
		instructions: [
			'Handfläche nach oben, ziehe die Finger mit der anderen Hand sanft zurück, bis du eine Dehnung in Unterarm und Bizeps spürst.',
			'Halte die Position 20–30 Sekunden – eine sanfte Dehnung, kein Schmerz.',
			'Löse die Hand langsam und entspanne den Arm.',
			'Wiederhole die Dehnung mit dem anderen Arm.',
		],
	},
	'elbow-up-and-down-dynamic-plank': {
		name: 'Unterarmstütz auf und ab',
		overview: 'Dynamische Plank-Variante, die Rumpf, Arme und Schultern trainiert.',
		instructions: [
			'Beginne im Unterarmstütz, die Ellbogen unter den Schultern, der Körper in einer geraden Linie.',
			'Setze eine Hand unter die Schulter, dann die andere, und drücke dich auf gestreckte Arme hoch.',
			'Senke dich zurück auf einen Unterarm, dann auf den anderen. Die Hüfte bleibt möglichst ruhig.',
			'Beginne jedes Mal mit dem anderen Arm.',
		],
	},
	'elbows-back-stretch': {
		name: 'Ellbogen-Rückdehnung',
		overview: 'Dehnung für Brust und vordere Schultern, verbessert die Oberkörperhaltung.',
		instructions: [
			'Beuge die Ellbogen, sodass die Hände nach oben zeigen und die Handflächen nach vorn.',
			'Bringe die Ellbogen hinter dem Rücken so weit wie möglich zusammen, Hände zeigen weiter nach oben.',
			'Halte die Dehnung 20–30 Sekunden und spüre die Dehnung in Brust und vorderen Schultern.',
			'Bringe die Arme langsam zurück und wiederhole.',
		],
	},
	'elevated-push-up': {
		name: 'Defizit-Liegestütz',
		overview: 'Liegestütz mit den Händen auf zwei Blöcken. Die Brust sinkt tiefer als die Hände und arbeitet über einen grösseren Bewegungsumfang.',
		instructions: [
			'Stelle zwei stabile Blöcke oder Liegestützgriffe etwas breiter als schulterbreit auf und setze je eine Hand darauf. Der Körper bildet eine gerade Linie von Kopf bis Fersen.',
			'Senke die Brust zwischen die Blöcke, bis du eine Dehnung spürst, so tief, wie es die Schultern ohne Schmerzen erlauben.',
			'Drücke dich zurück nach oben, bis die Arme gestreckt sind, der Rumpf bleibt angespannt.',
		],
	},
	'feet-ankles-rotation-stretch': {
		name: 'Fuss- und Sprunggelenk-Kreisen',
		overview: 'Mobilitätsübung für Füsse und Sprunggelenke, verbessert Beweglichkeit und beugt Verletzungen vor.',
		instructions: [
			'Hebe einen Fuss vom Boden ab, das Bein gestreckt oder leicht gebeugt.',
			'Bewege den Fuss kreisförmig – etwa 10 Umdrehungen im Uhrzeigersinn.',
			'Wechsle die Richtung und kreise 10 Mal gegen den Uhrzeigersinn.',
			'Setze den Fuss ab und wiederhole mit dem anderen Fuss.',
		],
	},
	'feet-ankles-side-to-side-stretch': {
		name: 'Fuss- und Sprunggelenk-Dehnung seitlich',
		overview: 'Seitliche Fuss- und Sprunggelenkdehnung zur Verbesserung der Beweglichkeit.',
		instructions: [
			'Ziehe die Füsse und Sprunggelenke an und richte die Zehen zum Körper.',
			'Bewege Füsse und Sprunggelenke langsam von Seite zu Seite, die Beine bleiben gerade und still.',
			'Achte darauf, dass die Bewegung aus den Sprunggelenken kommt, nicht aus Hüfte oder Knie.',
			'Führe die Bewegung 30 Sekunden bis eine Minute fort, dann Pause und wiederholen.',
		],
	},
	'feet-ankles-stretch': {
		name: 'Fuss- und Sprunggelenk-Dehnung',
		overview: 'Dehnung für Füsse und Sprunggelenke zur Verbesserung der Flexibilität und Fussgesundheit.',
		instructions: [
			'Setze dich mit nach vorn gestreckten Beinen hin.',
			'Strecke die Füsse langsam nach vorn, Zehen so weit wie angenehm vom Körper weg.',
			'Halte die Position 20–30 Sekunden und spüre eine sanfte Dehnung in Sprunggelenken und Fussgewölben.',
			'Ziehe dann die Zehen zum Körper und halte erneut 20–30 Sekunden, um die Rückseite der Sprunggelenke zu dehnen.',
			'Wiederhole einige Male.',
		],
	},
	'flutter-kicks': {
		name: 'Flatterkicks',
		overview: 'Bauchübung für die unteren Bauchmuskeln und Hüftbeuger, verbessert Rumpfstabilität.',
		instructions: [
			'Lege dich auf den Rücken, die Beine gestreckt, die Hände neben oder unter der Hüfte. Drücke den unteren Rücken in den Boden.',
			'Hebe beide Beine etwa 15 cm vom Boden.',
			'Bewege die Beine in kleinen, schnellen Schlägen gegengleich auf und ab.',
			'Höre auf oder hebe die Beine höher, wenn sich der untere Rücken vom Boden löst.',
		],
	},
	'forearm-supination-articulations': {
		name: 'Unterarmdrehung nach aussen (Supination)',
		overview: 'Drehung des Unterarms, bis die Handfläche nach oben zeigt, mit einer leichten Kurzhantel. Kräftigt die Muskeln, die den Unterarm drehen.',
		instructions: [
			'Halte eine leichte Kurzhantel senkrecht, der Ellbogen ist 90 Grad gebeugt und nah am Körper, die Handfläche zeigt nach innen.',
			'Drehe den Unterarm langsam nach aussen, bis die Handfläche nach oben zeigt. Ellbogen und Oberarm bleiben still.',
			'Halte einen Moment und drehe langsam zurück.',
			'Mache alle Wiederholungen und wechsle dann den Arm.',
		],
	},
	'forward-flexion-neck-stretch': {
		name: 'Nackenbeugung nach vorn',
		overview: 'Dehnung für den Nacken, das Kinn geht zur Brust. Gut nach langem Sitzen.',
		instructions: [
			'Sitze oder stehe aufrecht, die Schultern sind locker.',
			'Senke das Kinn langsam Richtung Brust, bis du eine sanfte Dehnung im Nacken spürst. Der Rücken bleibt aufrecht.',
			'Halte 20–30 Sekunden und atme ruhig.',
			'Hebe den Kopf langsam wieder. Wiederhole 3–5 Mal.',
		],
	},
	'front-and-back-neck-stretch': {
		name: 'Nackendehnung vor und zurück',
		overview: 'Nackendehnung nach vorn und hinten zur Linderung von Steifheit und Verbesserung der Haltung.',
		instructions: [
			'Sitze oder stehe aufrecht, die Schultern sind locker.',
			'Neige den Kopf sanft nach hinten und schaue zur Decke. Halte 5–10 Sekunden. Komm zurück, wenn dir schwindlig wird.',
			'Kehre zur Mitte zurück und senke dann das Kinn zur Brust. Halte 15–30 Sekunden.',
			'Kehre zur Mitte zurück und wiederhole 2–4 Mal.',
		],
	},
	'front-plank-toe-tap': {
		name: 'Hoher Stütz mit Fusstippen',
		overview: 'Stütz auf gestreckten Armen, bei dem abwechselnd ein Fuss zur Seite tippt. Der Rumpf hält den Körper ruhig.',
		instructions: [
			'Beginne im hohen Stütz, die Hände unter den Schultern, die Arme gestreckt, der Körper in einer geraden Linie.',
			'Hebe den rechten Fuss und tippe mit den Zehen seitlich auf den Boden. Die Hüfte bleibt ruhig.',
			'Setze ihn zurück und wiederhole mit dem linken Fuss.',
			'Wechsle weiter ab.',
		],
	},
	'front-plank-with-leg-lift': {
		name: 'Unterarmstütz mit Beinheben',
		overview: 'Plank mit Beinheben für Rumpfstabilität, Balance und Kräftigung von Rücken und Gesäss.',
		instructions: [
			'Beginne im Unterarmstütz, die Ellbogen unter den Schultern, der Körper in einer geraden Linie.',
			'Hebe ein gestrecktes Bein etwa auf Hüfthöhe. Die Hüfte sinkt und dreht sich nicht.',
			'Halte einige Sekunden und senke es langsam ab.',
			'Wechsle das Bein bei jeder Wiederholung.',
		],
	},
	'front-toe-touching': {
		name: 'Zehenberührung nach vorn',
		overview: 'Vorbeuge im Stehen zu den Zehen. Dehnt hintere Oberschenkel, Waden und unteren Rücken.',
		instructions: [
			'Stelle dich hüftbreit hin, die Knie gestreckt, aber nicht durchgedrückt.',
			'Beuge dich langsam aus der Hüfte nach vorn und greife Richtung Zehen, so weit es angenehm ist.',
			'Halte einige Sekunden. Du spürst die Dehnung an der Rückseite der Oberschenkel.',
			'Richte dich langsam auf und wiederhole.',
		],
	},
	'hammer-curl-cable': {
		name: 'Hammercurl (Kabelzug)',
		overview: 'Curl am tiefen Kabelzug mit Seil, die Handflächen zeigen zueinander. Trainiert Unterarme und Bizeps.',
		instructions: [
			'Befestige ein Seil am tiefen Kabelzug. Greife beide Enden, die Handflächen zueinander, und gehe einen Schritt zurück.',
			'Hebe das Seil zu den Schultern, die Daumen zeigen nach oben. Die Ellbogen bleiben an den Seiten.',
			'Halte kurz und senke es dann langsam ab, bis die Arme gestreckt sind.',
		],
	},
	'handstand-push-up': {
		name: 'Handstand-Liegestütz',
		overview: 'Überkopfdrücken mit dem ganzen Körpergewicht im Handstand. Trainiert Schultern und Trizeps und ist nur für Fortgeschrittene.',
		instructions: [
			'Setze die Hände schulterbreit auf und schwinge dich in den Handstand. Beginne an einer Wand; frei ist es schwerer.',
			'Spanne Rumpf und Gesäss an, damit der Körper eine Linie bleibt.',
			'Beuge die Ellbogen und senke den Kopf langsam, bis er den Boden leicht berührt.',
			'Drücke dich hoch, bis die Arme gestreckt sind.',
		],
	},

	// ── Batch 3 (71–110) ───────────────────────────────────────────────
	'incline-push-up': {
		name: 'Liegestütz erhöht (Hände auf der Bank)',
		overview: 'Liegestütz-Variante an erhöhter Fläche, ideal für Einsteiger zum Aufbau von Oberkörperkraft.',
		instructions: [
			'Stütze die Hände etwas breiter als schulterbreit auf die Kante einer Bank. Gehe mit den Füssen zurück, bis der Körper eine gerade Linie bildet.',
			'Senke die Brust zur Bank.',
			'Drücke dich hoch, bis die Arme gestreckt sind. Der Rumpf bleibt angespannt.',
			'Je höher die Stütze, desto leichter wird es.',
		],
	},
	'inverted-chin-curl-bent-knee-chairs': {
		name: 'Invertierter Klimmzug zwischen Stühlen (Knie gebeugt)',
		overview: 'Invertierte Zugübung zwischen Stühlen für Arme, Schultern und Rumpf.',
		instructions: [
			'Setze dich auf den Boden zwischen die Stühle, platziere die Hände auf den Sitzkanten, Finger zeigen zu den Füssen. Beuge die Knie, Füsse flach auf dem Boden.',
			'Drücke dich mit den Armen hoch und ziehe den Körper nach oben, halte den Rücken gerade und den Rumpf angespannt.',
			'Ziehe dich weiter hoch, bis die Brust auf Höhe der Stühle ist. Halte oben kurz inne.',
			'Senke den Körper langsam und kontrolliert zurück.',
		],
	},
	'jump-split': {
		name: 'Sprung-Ausfallschritt',
		overview: 'Intensive Sprungübung mit Beinwechsel in der Luft für Beine, Gesäss und Rumpf, fördert Explosivkraft, Balance und Ausdauer.',
		instructions: [
			'Beginne im Ausfallschritt, ein Fuss vorn, einer hinten, beide Knie etwa 90 Grad gebeugt, das hintere Knie knapp über dem Boden.',
			'Springe explosiv nach oben, Rumpf angespannt, Rücken gerade.',
			'Wechsle in der Luft die Beine, sodass das hintere Bein nach vorn kommt.',
			'Lande weich auf den Fussballen, gehe direkt in den nächsten Ausfallschritt und wiederhole mit Beinwechsel bei jedem Sprung.',
		],
	},
	'jump-squat': {
		name: 'Sprungkniebeuge',
		overview: 'Explosive Sprungkniebeuge für Gesäss, Quadrizeps und Waden, verbessert Kraft und Ausdauer.',
		instructions: [
			'Stelle dich schulterbreit hin.',
			'Gehe mit geradem Rücken in die Hocke, das Gesäss schiebt nach hinten.',
			'Springe so hoch wie möglich.',
			'Lande weich auf den Fussballen mit gebeugten Knien und gehe direkt in die nächste Kniebeuge.',
		],
	},
	'jumping-jack': {
		name: 'Hampelmann',
		overview: 'Ganzkörperübung, die Herz-Kreislauf-Fitness, Flexibilität und Koordination verbessert.',
		instructions: [
			'Stelle die Füsse zusammen, die Arme hängen an den Seiten.',
			'Springe mit den Füssen auseinander und schwinge die Arme seitlich über den Kopf.',
			'Springe sofort in die Ausgangsposition zurück.',
			'Lande weich mit leicht gebeugten Knien und halte einen gleichmässigen Rhythmus.',
		],
	},
	'jumping-pistol-squat': {
		name: 'Pistol Squat mit Sprung',
		overview: 'Fortgeschrittene einbeinige Sprungkniebeuge für Kraft, Balance und Explosivität.',
		instructions: [
			'Stelle dich auf ein Bein. Strecke das andere Bein und beide Arme nach vorn.',
			'Gehe auf dem Standbein so tief in die Hocke, wie die Ferse am Boden bleibt.',
			'Springe explosiv hoch.',
			'Lande weich auf demselben Bein und gehe direkt in die nächste Kniebeuge. Mache alle Wiederholungen und wechsle dann das Bein.',
		],
	},
	'kneeling-push-up-to-child-pose': {
		name: 'Liegestütz kniend zur Kindeshaltung',
		overview: 'Liegestütz auf den Knien, gefolgt von der Kindeshaltung. Trainiert Brust und Trizeps und dehnt dazwischen den Rücken.',
		instructions: [
			'Stütze dich auf Knie und Hände, die Hände etwas breiter als schulterbreit, der Körper von Kopf bis Knie in einer Linie.',
			'Senke die Brust bis knapp über den Boden und drücke dich hoch.',
			'Schiebe die Hüfte nach hinten zu den Fersen, senke die Brust und strecke die Arme nach vorn aus.',
			'Halte einige Sekunden und komm dann nach vorn in den nächsten Liegestütz.',
		],
	},
	'kneeling-rotational-push-up': {
		name: 'Rotations-Liegestütz kniend',
		overview: 'Liegestütz-Variante mit Rotation für Brust, Arme und Rumpfstabilität.',
		instructions: [
			'Beginne im Liegestütz auf den Knien, die Hände etwas breiter als schulterbreit, der Körper von Kopf bis Knie in einer Linie.',
			'Senke die Brust bis knapp über den Boden und drücke dich hoch.',
			'Drehe den Oberkörper zu einer Seite und strecke diesen Arm zur Decke. Der Blick folgt der Hand.',
			'Setze die Hand wieder auf und drehe dich nach dem nächsten Liegestütz zur anderen Seite.',
		],
	},
	'kneeling-toe-up-hamstring-stretch': {
		name: 'Kniende Hamstring-Dehnung (Zehen hoch)',
		overview: 'Dehnung der hinteren Oberschenkel auf einem Knie. Das vordere Bein ist gestreckt und die Zehen sind angezogen, sodass auch die Wade gedehnt wird.',
		instructions: [
			'Strecke das vordere Bein langsam gerade nach vorn, Fuss bleibt flach auf dem Boden.',
			'Hebe die Zehen des gestreckten Beins Richtung Decke an, Ferse bleibt am Boden, bis du eine Dehnung im hinteren Oberschenkel spürst.',
			'Halte die Dehnung 20–30 Sekunden und atme gleichmässig.',
			'Löse die Dehnung langsam und wechsle das Bein.',
		],
	},
	'l-pull-up': {
		name: 'L-Klimmzug',
		overview: 'Anspruchsvoller Klimmzug mit L-Position, der Rücken, Arme, Schultern und Rumpf intensiv trainiert.',
		instructions: [
			'Hänge dich im Obergriff an eine Klimmzugstange, die Hände etwas breiter als schulterbreit.',
			'Hebe die gestreckten Beine, bis sie parallel zum Boden sind und der Körper ein L bildet.',
			'Ziehe dich hoch, bis das Kinn über der Stange ist. Die Beine bleiben oben.',
			'Senke dich langsam ab. Beuge die Knie, wenn du das L nicht halten kannst.',
		],
	},
	'l-sit-on-floor': {
		name: 'L-Sitz am Boden',
		overview: 'Anspruchsvolle Halteübung: Die Hände tragen den ganzen Körper, die gestreckten Beine schweben waagrecht. Trainiert Bauch und Hüftbeuger.',
		instructions: [
			'Setze dich mit gestreckten Beinen hin, die Handflächen neben der Hüfte auf dem Boden.',
			'Drücke dich hoch, bis die Arme gestreckt sind und das Gesäss den Boden verlässt. Schiebe die Schultern nach unten.',
			'Hebe die gestreckten Beine, bis sie parallel zum Boden sind.',
			'Halte so lange wie möglich und senke dich langsam ab. Mit gebeugten Knien ist es leichter.',
		],
	},
	'lateral-raise-towel': {
		name: 'Seitheben mit Handtuch',
		overview: 'Seitheben mit Handtuch für die Schultern, verbessert Schulterstärke und -stabilität.',
		instructions: [
			'Halte die Arme gestreckt und hebe das Handtuch langsam seitlich an, bis die Arme parallel zum Boden sind. Halte dabei Spannung auf dem Handtuch.',
			'Halte oben kurz inne und spüre die Anspannung in den Schultern.',
			'Senke die Arme langsam und kontrolliert zurück.',
			'Wiederhole für die gewünschte Anzahl.',
		],
	},
	'left-hook-boxing': {
		name: 'Linker Haken (Boxen)',
		overview: 'Kurzer, bogenförmiger Schlag mit der vorderen Hand. Die Kraft kommt aus der Drehung von Fuss, Hüfte und Rumpf; Brust und Schultern arbeiten mit.',
		instructions: [
			'Stelle den linken Fuss nach vorn und halte die Fäuste am Gesicht.',
			'Drehe Hüfte und Rumpf nach rechts und drehe dich dabei auf dem linken Fussballen.',
			'Lass den linken Arm in einem flachen Bogen folgen, der Ellbogen ist etwa 90 Grad gebeugt und auf Höhe der Faust.',
			'Ziehe die Faust sofort zum Gesicht zurück. Die rechte Hand bleibt immer oben.',
		],
	},
	'lever-seated-calf-raise': {
		name: 'Wadenheben sitzend (Maschine)',
		overview: 'Wadenheben im Sitzen an der Maschine. Mit gebeugten Knien arbeitet vor allem der Soleus, der tiefe Wadenmuskel.',
		instructions: [
			'Setze dich an die Maschine, die Fussballen auf der Trittstange, das Polster liegt auf den unteren Oberschenkeln. Löse das Gewicht.',
			'Senke die Fersen langsam, bis du eine Dehnung in den Waden spürst.',
			'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
		],
	},
	'lever-stepper': {
		name: 'Stepper (Maschine)',
		overview: 'Stepper-Übung für den Unterkörper, verbessert Ausdauer und stärkt Gesäss und Oberschenkel.',
		instructions: [
			'Steige mit den ganzen Füssen auf die Pedale und halte die Griffe leicht. Bleib aufrecht und stütze dich nicht ab.',
			'Drücke ein Pedal nach unten, während das andere hochkommt.',
			'Wechsle in gleichmässigem Tempo ab.',
			'Werde am Ende allmählich langsamer.',
		],
	},
	'lying-double-legs-biceps-curl-towel': {
		name: 'Beidbeiniger Bizepscurl liegend mit Handtuch',
		overview: 'Bizepscurl im Liegen mit Handtuch, trainiert Bizeps und Bauchmuskulatur.',
		instructions: [
			'Strecke die Arme über den Kopf, Handtuch straff gespannt, Handflächen nach vorn.',
			'Ziehe das Handtuch zur Stirn, indem du die Ellbogen beugst. Die Oberarme bleiben still.',
			'Halte oben kurz inne und spüre die Anspannung im Bizeps.',
			'Strecke die Arme langsam wieder über den Kopf und wiederhole.',
		],
	},
	'lying-double-legs-hammer-curl-towel': {
		name: 'Beidbeiniger Hammercurl liegend mit Handtuch',
		overview: 'Hammercurl im Liegen mit Handtuch für Bizeps, Unterarme und Rumpf.',
		instructions: [
			'Beuge die Knie, hebe beide Beine vom Boden und lege das Handtuch unter die Füsse. Halte je ein Ende in jeder Hand.',
			'Halte die Ellbogen nah am Körper und ziehe das Handtuch Richtung Schultern, indem du die Ellbogen beugst.',
			'Halte oben kurz und spüre die Anspannung im Bizeps.',
			'Strecke die Arme kontrolliert zurück und wiederhole.',
		],
	},
	'lying-leg-raise-and-hold': {
		name: 'Beinheben liegend mit Halten',
		overview: 'Beinheben im Liegen mit Halteposition, stärkt Bauchmuskeln und Hüftbeuger.',
		instructions: [
			'Lege dich auf den Rücken, die Beine gestreckt, die Arme neben dem Körper. Drücke den unteren Rücken in den Boden.',
			'Hebe beide Beine gestreckt, bis sie senkrecht nach oben zeigen.',
			'Halte einige Sekunden.',
			'Senke sie langsam, ohne den Boden zu berühren und nur so weit, wie der untere Rücken unten bleibt.',
		],
	},
	'lying-lower-back-stretch': {
		name: 'Dehnung unterer Rücken im Liegen',
		overview: 'Dehnung im Liegen für den unteren Rücken, lindert Verspannungen und verbessert Flexibilität.',
		instructions: [
			'Hebe langsam ein Knie an und ziehe es mit den Händen sanft zur Brust. Das andere Bein bleibt flach auf dem Boden.',
			'Halte die Position 15–30 Sekunden und spüre eine sanfte Dehnung im unteren Rücken.',
			'Senke das Bein langsam ab und wiederhole mit dem anderen Bein.',
			'Führe die Übung mehrmals pro Seite durch.',
		],
	},
	'lying-scissor-kick': {
		name: 'Scherenkick liegend',
		overview: 'Rumpfübung in Rückenlage: Die Beine senken und heben sich abwechselnd, der Bauch hält den unteren Rücken am Boden.',
		instructions: [
			'Lege dich auf den Rücken, die Arme neben dem Körper. Drücke den unteren Rücken in den Boden.',
			'Hebe beide Beine gestreckt auf etwa 45 Grad.',
			'Senke ein Bein langsam Richtung Boden, das andere bleibt oben.',
			'Hebe es wieder und senke dann das andere. Gehe weniger tief, wenn sich der untere Rücken löst.',
		],
	},
	'neck-circle-stretch': {
		name: 'Nackenkreisen',
		overview: 'Nackenkreisen zur Verbesserung der Flexibilität und Linderung von Nackenverspannungen.',
		instructions: [
			'Neige den Kopf langsam zur rechten Schulter, Ohr Richtung Schulter, halte einige Sekunden.',
			'Rolle den Kopf langsam nach vorn zur Brust und weiter zur linken Schulter.',
			'Setze die Kreisbewegung fort, indem du den Kopf nach hinten und zurück zur rechten Seite führst.',
			'Wiederhole in beide Richtungen für die gewünschte Anzahl.',
		],
	},
	'glute-bridge': {
		name: '',  // uses static exercises.ts name
		overview: 'Hüftheben vom Boden mit Eigengewicht für das Gesäss, schonend für den Rücken.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'kettlebell-swing': {
		name: '',  // uses static exercises.ts name
		overview: 'Explosive Hüftstreckung, die Gesäss und hintere Oberschenkel trainiert und den Puls hochtreibt.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'chest-press-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Drücken im Sitzen für die Brust, mit fester Führung und leicht zu lernen.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'chest-fly-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Isoliert die Brust in einem weiten Bogen mit gleichmässigem Widerstand.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hip-abduction-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Übung im Sitzen für das seitliche Gesäss, das die Hüfte stabilisiert.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'mountain-climber': {
		name: '',  // uses static exercises.ts name
		overview: 'Rumpfübung in der Liegestützposition, die Knie ziehen abwechselnd zur Brust. Schneller ausgeführt ein Konditionstraining.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'neck-side-stretch': {
		name: 'Seitliche Nackendehnung',
		overview: 'Seitliche Nackendehnung zur Reduzierung von Verspannungen und Verbesserung der Beweglichkeit.',
		instructions: [
			'Sitze oder stehe aufrecht, Schultern entspannt.',
			'Neige den Kopf langsam nach rechts, Ohr Richtung Schulter, ohne die Schulter hochzuziehen, bis du links eine sanfte Dehnung im Nacken spürst.',
			'Halte 15–30 Sekunden und atme tief.',
			'Bringe den Kopf langsam in die Mitte zurück und wiederhole auf der anderen Seite. 3–5 Runden pro Seite.',
		],
	},
	'one-arm-reverse-wrist-curl': {
		name: 'Einarmiger Reverse-Handgelenkcurl (Kurzhantel)',
		overview: 'Kräftigung der Unterarme und Verbesserung der Griffkraft und Handgelenkstabilität.',
		instructions: [
			'Setze dich hin und lege den Unterarm auf den Oberschenkel, die Hand ragt über das Knie, die Handfläche zeigt nach unten. Halte eine leichte Kurzhantel.',
			'Lass die Hand langsam sinken.',
			'Hebe den Handrücken so weit wie möglich Richtung Decke. Der Unterarm bleibt auf dem Oberschenkel.',
			'Halte kurz. Mache alle Wiederholungen und wechsle dann den Arm.',
		],
	},
	'one-arm-wrist-curl': {
		name: 'Einarmiger Handgelenkcurl (Kurzhantel)',
		overview: 'Unterarmübung für Griffkraft und Handgelenkstabilität.',
		instructions: [
			'Setze dich hin und lege den Unterarm auf den Oberschenkel, die Hand ragt über das Knie, die Handfläche zeigt nach oben. Halte eine Kurzhantel.',
			'Lass die Hand langsam so weit wie möglich sinken.',
			'Beuge das Handgelenk und hebe die Kurzhantel. Der Unterarm bleibt auf dem Oberschenkel.',
			'Mache alle Wiederholungen und wechsle dann den Arm.',
		],
	},
	'one-leg-floor-calf-raise': {
		name: 'Einbeiniges Wadenheben',
		overview: 'Einbeiniges Wadenheben am Boden zur Kräftigung und Definition der Wadenmuskulatur.',
		instructions: [
			'Stelle dich auf einen Fuss und hebe den anderen hinten an. Halte dich fest, wenn du das Gleichgewicht verlierst.',
			'Hebe die Ferse langsam so hoch wie möglich.',
			'Halte einen Moment und senke sie dann langsam ab.',
			'Mache alle Wiederholungen und wechsle dann den Fuss.',
		],
	},
	'palms-in-incline-bench-press': {
		name: 'Schrägbankdrücken im Neutralgriff (Kurzhantel)',
		overview: 'Schrägbankdrücken mit zwei Kurzhanteln, die Handflächen zeigen zueinander. Trainiert obere Brust, vordere Schultern und Trizeps und ist oft angenehmer für die Schultern.',
		instructions: [
			'Stelle die Bank auf 30–45 Grad. Setze dich mit je einer Kurzhantel auf den Oberschenkeln hin und lehne dich zurück.',
			'Drücke die Kurzhanteln über die Schultern hoch, die Handflächen zeigen zueinander.',
			'Senke sie langsam, die Ellbogen nah am Körper, bis sie neben der oberen Brust sind.',
			'Drücke sie wieder hoch, bis die Arme fast gestreckt sind.',
		],
	},
	'peroneals-stretch': {
		name: 'Dehnung der äusseren Wade (Peroneus)',
		overview: 'Dehnung der Peronealmuskulatur an der Aussenseite des Unterschenkels für Flexibilität und Balance.',
		instructions: [
			'Setze dich hin und lege einen Knöchel auf das andere Knie.',
			'Halte den Fuss mit beiden Händen. Strecke ihn und ziehe ihn zu dir, sodass die Fusssohle nach oben dreht.',
			'Halte 20–30 Sekunden. Du spürst die Dehnung an der Aussenseite des Unterschenkels.',
			'Wechsle das Bein.',
		],
	},
	'pike-push-up': {
		name: 'Pike-Liegestütz',
		overview: 'Liegestütz-Variante in Pike-Position, die gezielt die Schultern und obere Brust trainiert.',
		instructions: [
			'Beginne in der Liegestützposition. Gehe mit den Füssen Richtung Hände und schiebe die Hüfte hoch, bis der Körper ein umgekehrtes V bildet.',
			'Beuge die Ellbogen und senke den Kopf zwischen die Hände, bis er fast den Boden berührt. Die Hüfte bleibt oben.',
			'Drücke dich hoch, bis die Arme gestreckt sind.',
		],
	},
	'pike-to-cobra-push-up': {
		name: 'Pike-zu-Cobra-Liegestütz',
		overview: 'Fliessender Liegestütz aus der Pike-Position zwischen den Händen hindurch in die Kobra. Trainiert Brust, Schultern und Trizeps und hält Hüfte und Rücken beweglich.',
		instructions: [
			'Beginne in der Pike-Position: Hände und Füsse am Boden, die Hüfte hoch, der Körper wie ein umgekehrtes V.',
			'Beuge die Ellbogen und gleite mit der Brust nach unten und vorn, knapp über dem Boden zwischen den Händen hindurch.',
			'Strecke die Arme und hebe die Brust in die Kobra, die Hüfte bleibt tief.',
			'Schiebe die Hüfte wieder hoch in die Pike-Position und wiederhole.',
		],
	},
	'pull-up-bent-knee-chairs': {
		name: 'Klimmzug zwischen Stühlen (Knie gebeugt)',
		overview: 'Klimmzug-Alternative zwischen Stühlen für Oberkörperkraft ohne Klimmzugstange.',
		instructions: [
			'Stelle dich zwischen die Stühle und greife die Lehnen oder Sitzflächen fest.',
			'Ziehe den Körper langsam nach oben, halte die Knie gebeugt und den Rumpf angespannt.',
			'Ziehe dich hoch, bis die Brust auf Höhe der Griffe ist.',
			'Senke den Körper kontrolliert zurück und wiederhole.',
		],
	},
	'push-up-on-forearms': {
		name: 'Liegestütz auf Unterarmen',
		overview: 'Liegestütz von den Unterarmen auf gestreckte Arme, der vor allem den Trizeps trainiert. Brust und vordere Schultern helfen mit, der Rumpf hält den Körper gerade.',
		instructions: [
			'Beginne im hohen Stütz: Arme gestreckt, Hände schulterbreit und etwas vor den Schultern, Körper von Kopf bis Fersen in einer Linie.',
			'Beuge beide Ellbogen gleichzeitig und senke dich kontrolliert ab, bis die Unterarme auf dem Boden liegen. Die Hände bleiben, wo sie sind.',
			'Drücke dich über die Handflächen hoch und strecke beide Arme gleichzeitig, bis du wieder im hohen Stütz bist.',
			'Halte Rumpf und Gesäss die ganze Zeit angespannt, damit die Hüfte weder durchhängt noch nach oben ausweicht.',
		],
	},
	'quick-feet': {
		name: 'Schnelle Füsse (Quick Feet)',
		overview: 'Schnelligkeitsübung, die Agilität, Koordination und Herz-Kreislauf-Fitness verbessert.',
		instructions: [
			'Stelle dich schulterbreit hin, die Knie gebeugt, der Oberkörper leicht nach vorn geneigt, das Gewicht auf den Fussballen.',
			'Laufe auf der Stelle mit winzigen Schritten so schnell wie möglich. Die Füsse heben nur wenige Zentimeter ab.',
			'Lass die Arme mitschwingen.',
			'Halte 15–30 Sekunden durch, mache eine Pause und wiederhole.',
		],
	},
	'reverse-lunge': {
		name: 'Ausfallschritt rückwärts',
		overview: 'Ausfallschritt rückwärts für Quadrizeps, Gesäss und hintere Oberschenkel, verbessert Balance.',
		instructions: [
			'Stehe aufrecht, Füsse hüftbreit.',
			'Mache mit dem rechten Fuss einen Schritt nach hinten und senke den Körper, bis der linke Oberschenkel parallel zum Boden ist und das rechte Knie knapp darüber schwebt.',
			'Halte die Brust oben und das linke Knie über dem linken Knöchel.',
			'Drücke dich mit dem vorderen Fuss ab und kehre in die Ausgangsposition zurück.',
			'Wiederhole mit dem linken Bein nach hinten und wechsle weiter ab.',
		],
	},
	'right-cross-boxing': {
		name: 'Rechter Cross (Boxen)',
		overview: 'Gerader Schlag mit der hinteren Hand. Die Kraft kommt aus Bein, Hüfte und Rumpf; Schulter, Brust und Trizeps bringen sie ins Ziel.',
		instructions: [
			'Stelle den linken Fuss nach vorn und halte die Fäuste am Kinn.',
			'Stosse dich mit dem hinteren Fuss ab, drehe dich auf dem Ballen und bringe rechte Hüfte und Schulter nach vorn.',
			'Schlage mit dem rechten Arm gerade nach vorn. Am Ende zeigt die Handfläche zum Boden, der Daumen nach innen, das Handgelenk ist gerade.',
			'Ziehe die Faust gerade zum Kinn zurück. Die linke Hand bleibt immer oben.',
		],
	},
	'right-hook-boxing': {
		name: 'Rechter Haken (Boxen)',
		overview: 'Bogenförmiger Schlag mit der hinteren Hand. Die Kraft kommt aus der Drehung von Fuss, Hüfte und Rumpf; Brust und Schultern arbeiten mit.',
		instructions: [
			'Stelle den linken Fuss nach vorn und halte die Fäuste oben nah am Gesicht zur Deckung.',
			'Drehe Hüfte und Oberkörper nach links und schwenke auf dem Ballen des hinteren Fusses – das gibt dem Schlag Kraft.',
			'Schwinge den rechten Arm in einem horizontalen Bogen, Ellbogen im 90-Grad-Winkel, Handfläche nach unten.',
			'Ziehe den Arm nach dem Schlag sofort in die Ausgangsposition zurück.',
		],
	},
	'rotating-neck-stretch': {
		name: 'Rotations-Nackendehnung',
		overview: 'Rotations-Nackendehnung zur Verbesserung der Beweglichkeit und Linderung von Steifheit.',
		instructions: [
			'Sitze oder stehe aufrecht, die Schultern sind locker.',
			'Drehe den Kopf langsam nach rechts, bis du eine sanfte Dehnung spürst. Halte 15–30 Sekunden, dann nach links.',
			'Neige das rechte Ohr zur rechten Schulter, ohne die Schulter hochzuziehen. Halte 15–30 Sekunden, dann nach links.',
			'Kehre jedes Mal langsam zur Mitte zurück. Nichts sollte schmerzen.',
		],
	},
	'run-on-treadmill': {
		name: 'Laufen (Laufband)',
		overview: 'Vielseitiges Laufband-Training für Herz-Kreislauf-Fitness, Ausdauer und Muskelkraft.',
		instructions: [
			'Stehe auf den Seitenleisten, klemme den Sicherheitsschlüssel an und starte das Band langsam. Steige auf, wenn du bereit bist.',
			'Steigere das Tempo allmählich auf ein angenehmes Lauftempo.',
			'Laufe aufrecht in der Mitte des Bandes, den Blick nach vorn. Lass die Arme mitschwingen und halte dich nicht fest.',
			'Werde allmählich langsamer und steige erst ab, wenn das Band steht.',
		],
	},
	'seated-calf-raise-barbell': {
		name: 'Wadenheben sitzend (Langhantel)',
		overview: 'Wadenheben im Sitzen mit einer Langhantel auf den Oberschenkeln. Mit gebeugten Knien arbeitet vor allem der Soleus, der tiefe Wadenmuskel.',
		instructions: [
			'Setze dich ans Ende einer Bank, die Fussballen auf einem Block oder einer Hantelscheibe. Lege die Langhantel knapp über den Knien auf die Oberschenkel, am besten mit Polster oder Handtuch.',
			'Halte die Stange und senke die Fersen langsam, bis du eine Dehnung in den Waden spürst.',
			'Drücke dich so hoch wie möglich auf die Zehenspitzen und halte kurz.',
		],
	},
	'seated-flexion-extension-neck': {
		name: 'Nackenbeugung und -streckung sitzend',
		overview: 'Sitzende Nackenbeugung und -streckung zur Verbesserung der Flexibilität und Reduzierung von Verspannungen.',
		instructions: [
			'Senke das Kinn langsam zur Brust (Beugung), halte einige Sekunden.',
			'Hebe den Kopf zurück in die Ausgangsposition und neige ihn dann sanft nach hinten (Streckung), halte einige Sekunden.',
			'Kehre in die Mitte zurück und wiederhole.',
			'Bewege dich langsam und kontrolliert, um Verspannungen zu vermeiden.',
		],
	},
	'seated-row-towel': {
		name: 'Rudern sitzend mit Handtuch',
		overview: 'Sitzendes Rudern mit Handtuch für Rücken, Arme und Schultern – kein Gerät nötig.',
		instructions: [
			'Halte ein Handtuch schulterbreit mit beiden Händen, Arme voll gestreckt auf Brusthöhe.',
			'Ziehe das Handtuch mit geradem Rücken und angespanntem Rumpf zum Körper, die Ellbogen gehen nach hinten.',
			'Halte kurz inne und drücke die Schulterblätter zusammen.',
			'Strecke die Arme langsam wieder aus und wiederhole.',
		],
	},
	'seated-shoulder-flexor-stretch': {
		name: 'Schulterdehnung vor der Brust (sitzend)',
		overview: 'Dehnung für die Rückseite der Schulter, ein Arm wird quer vor die Brust gezogen.',
		instructions: [
			'Sitze aufrecht, die Schultern sind locker. Strecke den rechten Arm auf Schulterhöhe nach vorn.',
			'Fasse mit der linken Hand den rechten Oberarm, nicht den Ellbogen, und ziehe ihn sanft vor die Brust, bis du eine Dehnung hinten in der Schulter spürst.',
			'Halte 20–30 Sekunden und atme ruhig.',
			'Wechsle den Arm.',
		],
	},
	'seated-shoulder-flexor-stretch-bent-knee': {
		name: 'Sitzende Schulterdehnung (Knie gebeugt)',
		overview: 'Dehnung für die vordere Schulter und den Bizeps, im Sitzen mit den Händen hinter dem Körper.',
		instructions: [
			'Sitze aufrecht auf einem Stuhl. Bringe den linken Arm über den Körper und halte ihn mit dem rechten Arm oberhalb des Ellbogens. Halte 15–30 Sekunden, dann Seite wechseln.',
			'Für eine Schultervertiefung: Verschränke die Finger hinter dem Rücken und strecke die Arme, hebe die Brust.',
			'Für eine Retraktordehnung: Strecke beide Arme nach vorn, verschränke die Finger und runde den oberen Rücken.',
			'Halte jede Position 15–30 Sekunden und atme gleichmässig.',
		],
	},
	'seated-single-leg-hamstring-stretch': {
		name: 'Sitzende einbeinige Hamstring-Dehnung',
		overview: 'Sitzende einbeinige Dehnung für die hintere Oberschenkelmuskulatur zur Verbesserung der Flexibilität.',
		instructions: [
			'Halte den Rücken gerade und lehne dich langsam an der Hüfte nach vorn zum gestreckten Bein, versuche den Fuss zu greifen.',
			'Halte die Dehnung 20–30 Sekunden und atme gleichmässig. Nicht wippen.',
			'Richte dich langsam wieder auf.',
			'Wiederhole mit dem anderen Bein.',
		],
	},
	'seated-straight-leg-calf-stretch': {
		name: 'Wadendehnung sitzend mit gestreckten Beinen',
		overview: 'Sitzende Wadendehnung mit gestreckten Beinen, verbessert Unterschenkelflexibilität.',
		instructions: [
			'Setze dich aufrecht mit gestreckten Beinen auf den Boden.',
			'Greife die Zehen oder lege ein Handtuch oder Band um die Fussballen und ziehe die Zehen zu dir, bis du eine Dehnung in den Waden spürst.',
			'Halte 20–30 Sekunden. Die Knie bleiben gestreckt.',
			'Löse die Dehnung und wiederhole 2–4 Mal.',
		],
	},
	'self-assisted-inverted-pullover': {
		name: 'Selbstunterstützter invertierter Pullover',
		overview: 'Dynamische Zugübung für Rücken, Schultern und Arme mit Selbstunterstützung.',
		instructions: [
			'Greife die Stange im weiten Griff, Handflächen vom Körper weg, Arme voll gestreckt.',
			'Spanne den Rumpf an und hebe die Hüfte vom Boden, ziehe den Körper nach oben und über die Stange.',
			'Nutze die Beinkraft zur Unterstützung, während du den Körper über die Stange rollst.',
			'Senke den Körper kontrolliert zurück und wiederhole.',
		],
	},
	'shoulder-stretch-behind-back': {
		name: 'Schulterdehnung hinter dem Rücken',
		overview: 'Dehnung, bei der sich die Hände hinter dem Rücken treffen, eine von oben, eine von unten. Dehnt den Trizeps des oberen und die vordere Schulter des unteren Arms.',
		instructions: [
			'Strecke einen Arm aus, beuge ihn am Ellbogen und greife hinter dem Kopf den Rücken hinunter.',
			'Greife mit dem anderen Arm hinter dem Rücken nach oben und versuche die Finger zu fassen.',
			'Halte die Dehnung 15–30 Sekunden. Falls die Finger sich nicht berühren, nutze ein Handtuch als Verlängerung.',
			'Wechsle die Arme und wiederhole.',
		],
	},
	'shoulder-tap-push-up': {
		name: 'Schultertippen-Liegestütz',
		overview: 'Dynamischer Liegestütz mit Schultertippen, trainiert Brust, Arme und Rumpfstabilität.',
		instructions: [
			'Beginne in der Liegestützposition, die Hände etwas breiter als schulterbreit, die Füsse etwa hüftbreit.',
			'Mache einen Liegestütz.',
			'Tippe oben mit der rechten Hand auf die linke Schulter. Die Hüfte bleibt gerade.',
			'Setze sie zurück, mache den nächsten Liegestütz und tippe mit der anderen Hand.',
		],
	},
	'side-lunge': {
		name: 'Seitlicher Ausfallschritt',
		overview: 'Seitlicher Ausfallschritt für Quadrizeps, hintere Oberschenkel, Gesäss und Hüfte, verbessert seitliche Beweglichkeit.',
		instructions: [
			'Stelle dich aufrecht hin. Mache mit dem rechten Fuss einen grossen Schritt nach rechts, der linke bleibt stehen.',
			'Schiebe die Hüfte nach hinten und beuge das rechte Knie. Das linke Bein bleibt gestreckt, das rechte Knie über dem rechten Fuss.',
			'Drücke dich mit dem rechten Fuss ab und kehre in die Ausgangsposition zurück.',
			'Wiederhole auf der linken Seite und wechsle weiter ab.',
		],
	},
	'side-lunge-stretch': {
		name: 'Seitliche Ausfallschritt-Dehnung',
		overview: 'Dehnung im Stehen für die Innenseite des gestreckten Beins.',
		instructions: [
			'Stelle dich breiter als schulterbreit hin, Zehen zeigen nach vorn.',
			'Verlagere das Gewicht auf eine Seite, beuge das Knie und schiebe die Hüfte nach hinten, das andere Bein bleibt gestreckt.',
			'Senke dich ab, bis du eine tiefe Dehnung an der Innenseite des gestreckten Beins spürst. Brust oben, Rücken gerade.',
			'Halte die Dehnung einige Sekunden, drücke dich dann mit dem gebeugten Bein zurück und wechsle die Seite.',
		],
	},

	// ── Batch 4 (111–145) ──────────────────────────────────────────────
	'side-push-neck-stretch': {
		name: 'Seitliche Nackendehnung mit Druck',
		overview: 'Seitliche Nackendehnung mit sanftem Druck zur Linderung von Verspannungen und Verbesserung der Haltung.',
		instructions: [
			'Drehe den Kopf langsam nach rechts, bis du eine sanfte Dehnung auf der linken Seite spürst.',
			'Drücke mit der rechten Hand den Kopf sanft weiter nach rechts, um die Dehnung zu verstärken. Kein Schmerz, nur leichter Druck.',
			'Halte die Position 15–30 Sekunden.',
			'Kehre in die Mitte zurück und wiederhole auf der anderen Seite.',
		],
	},
	'side-toe-touching': {
		name: 'Seitliches Zehenberühren',
		overview: 'Seitbeuge mit gestreckten Beinen im breiten Stand, die Hand geht zum Fuss. Dehnt hintere Oberschenkel, Innenseiten der Oberschenkel und die Rumpfseite.',
		instructions: [
			'Stelle die Füsse weit auseinander, die Beine gestreckt, die Arme zur Seite.',
			'Neige den Oberkörper nach rechts und führe die rechte Hand zum rechten Fuss. Der linke Arm zeigt nach oben.',
			'Gehe nur so weit, wie der Rücken gerade bleibt. Das Schienbein reicht auch.',
			'Richte dich langsam auf und wiederhole nach links.',
		],
	},
	'side-wrist-pull-stretch': {
		name: 'Dehnung der Handgelenkstrecker',
		overview: 'Dehnung für Handgelenk und Unterarm zur Verbesserung der Flexibilität und Vorbeugung von Überlastung.',
		instructions: [
			'Strecke den rechten Arm nach vorn, der Ellbogen ist gestreckt, die Handfläche zeigt nach unten.',
			'Drücke mit der linken Hand den Handrücken nach unten, sodass die Finger zum Boden zeigen, und ziehe sie sanft zu dir.',
			'Halte 15–30 Sekunden. Du spürst die Dehnung oben am Unterarm.',
			'Wechsle den Arm und wiederhole.',
		],
	},
	'single-leg-deadlift-arm-extended': {
		name: 'Standwaage (einbeiniges Kreuzheben)',
		overview: 'Einbeiniges Kreuzheben mit gestrecktem Arm für Rumpf, Gesäss und Balance.',
		instructions: [
			'Verlagere das Gewicht auf den rechten Fuss, das Knie leicht gebeugt.',
			'Beuge dich mit geradem Rücken aus der Hüfte nach vorn. Hebe dabei das linke Bein nach hinten und strecke den rechten Arm nach vorn, bis beide parallel zum Boden sind.',
			'Halte kurz in der T-Form und komm dann langsam und kontrolliert zurück.',
			'Mache alle Wiederholungen und wechsle dann die Seite.',
		],
	},
	'single-leg-squat': {
		name: 'Einbeinige Kniebeuge',
		overview: 'Anspruchsvolle einbeinige Kniebeuge für Unterkörperkraft, Balance und Stabilität.',
		instructions: [
			'Stelle dich auf ein Bein. Strecke das andere Bein und beide Arme nach vorn.',
			'Beuge das Standbein und setze dich nach hinten unten, so tief, wie die Ferse am Boden bleibt. Das Knie zeigt in Richtung der Zehen.',
			'Drücke dich durch die Ferse wieder hoch.',
			'Mache alle Wiederholungen und wechsle dann das Bein.',
		],
	},
	'single-leg-squat-with-support': {
		name: 'Einbeinige Kniebeuge mit Unterstützung',
		overview: 'Einbeinige Kniebeuge mit Stütze für Beinkraft und Balance – gut für Einsteiger.',
		instructions: [
			'Stelle dich neben einen Pfosten oder Türrahmen und halte dich mit einer Hand fest. Verlagere das Gewicht auf ein Bein und strecke das andere nach vorn.',
			'Beuge das Standbein langsam und gehe so tief, wie du die Bewegung kontrollierst. Die Ferse bleibt am Boden, das Knie zeigt in Richtung der Zehen.',
			'Drücke dich durch die Ferse wieder hoch. Ziehe mit der Hand nur so viel wie nötig.',
			'Mache alle Wiederholungen und wechsle dann das Bein.',
		],
	},
	'sissy-squat': {
		name: 'Sissy Squat',
		overview: 'Kniebeuge nur für den Quadrizeps: Die Knie gehen weit nach vorn, der Körper lehnt sich in einer Linie zurück. Beginne mit wenig Tiefe, wenn die Knie empfindlich sind.',
		instructions: [
			'Stelle dich hüftbreit hin und halte dich mit einer Hand an einem Pfosten fest. Spanne das Gesäss an.',
			'Hebe die Fersen, schiebe die Knie nach vorn und lehne dich zurück. Der Körper bleibt von den Knien bis zum Kopf in einer Linie; knicke nicht in der Hüfte ein.',
			'Gehe nur so tief, wie es sich für die Knie gut anfühlt.',
			'Drücke dich über die Fussballen hoch und strecke die Knie.',
		],
	},
	'sliding-floor-bridge-curl-towel': {
		name: 'Beinbeuger gleitend (Handtuch)',
		overview: 'Beinbeugen ohne Maschine: Auf glattem Boden gleiten die Fersen auf einem Handtuch weg und zurück. Trainiert die hinteren Oberschenkel, das Gesäss hält die Hüfte oben.',
		instructions: [
			'Lege dich auf glattem Boden auf den Rücken, die Knie gebeugt, die Fersen auf einem Handtuch, die Arme neben dem Körper.',
			'Hebe die Hüfte, bis Schultern, Hüfte und Knie eine gerade Linie bilden.',
			'Schiebe die Fersen langsam weg, bis die Beine fast gestreckt sind. Die Hüfte bleibt oben.',
			'Ziehe die Fersen zurück, senke dann die Hüfte und wiederhole.',
		],
	},
	'sliding-floor-pulldown-towel': {
		name: 'Gleitender Pulldown mit Handtuch',
		overview: 'Oberkörperzugübung am Boden mit Handtuch für Rücken, Schultern und Rumpf.',
		instructions: [
			'Lege dich flach auf den Rücken, Beine gestreckt, Füsse schulterbreit. Halte das Handtuch mit beiden Händen über dem Kopf.',
			'Gleite mit den Händen am Handtuch entlang und ziehe es zum Körper, während du den Oberkörper leicht anhebst. Rumpf angespannt.',
			'Ziehe weiter, bis die Hände auf Brusthöhe sind und die Schulterblätter zusammengedrückt sind.',
			'Gleite die Hände langsam zurück über den Kopf und wiederhole.',
		],
	},
	'split-squat': {
		name: 'Split Squat',
		overview: 'Einbeinbetonte Kniebeuge in Schrittstellung für Quadrizeps und Gesäss, schult zugleich das Gleichgewicht.',
		instructions: [
			'Stelle dich in Schrittstellung, ein Fuss deutlich vor dem anderen. Hände an der Hüfte oder zur Balance ausgestreckt.',
			'Halte den Oberkörper aufrecht und senke dich, bis das vordere Knie etwa 90 Grad gebeugt ist und das hintere knapp über dem Boden schwebt.',
			'Die vordere Ferse bleibt am Boden, das Knie über dem Knöchel.',
			'Drücke dich über die vordere Ferse zurück nach oben. Nach allen Wiederholungen die Beine wechseln.',
		],
	},
	'squat': {
		name: 'Kniebeuge',
		overview: 'Grundlegende Unterkörperübung für Quadrizeps, hintere Oberschenkel und Gesäss, verbessert Kraft und Mobilität.',
		instructions: [
			'Stelle dich etwa schulterbreit hin, die Zehen zeigen leicht nach aussen, die Arme sind zum Ausgleich nach vorn gestreckt.',
			'Beuge Hüfte und Knie, als würdest du dich auf einen Stuhl setzen. Die Brust bleibt oben, die Knie zeigen in Richtung der Zehen.',
			'Gehe so tief, bis die Oberschenkel parallel zum Boden sind oder tiefer. Die Fersen bleiben am Boden.',
			'Drücke dich mit dem ganzen Fuss wieder hoch.',
		],
	},
	'squat-thrust': {
		name: 'Squat Thrust (Burpee ohne Sprung)',
		overview: 'Burpee ohne Liegestütz und Sprung: Hocke, Füsse nach hinten, Füsse nach vorn, aufstehen. Trainiert Beine und Rumpf und treibt den Puls hoch.',
		instructions: [
			'Stelle dich schulterbreit hin. Gehe in die Hocke und setze die Hände vor den Füssen auf den Boden.',
			'Springe mit den Füssen nach hinten, bis der Körper eine gerade Linie bildet. Die Hüfte hängt nicht durch.',
			'Springe mit den Füssen zurück zu den Händen.',
			'Stehe ganz auf und wiederhole.',
		],
	},
	'stair-up': {
		name: 'Treppensteigen',
		overview: 'Treppensteigen zur Verbesserung der Herz-Kreislauf-Fitness, Beinkraft und Balance.',
		instructions: [
			'Setze den rechten Fuss ganz auf die erste Stufe und drücke dich hoch.',
			'Setze den linken Fuss auf die nächste Stufe und steige so weiter, ein Fuss pro Stufe.',
			'Bleib aufrecht und halte dich bei Bedarf am Geländer fest.',
			'Gehe oben langsam wieder hinunter und wiederhole.',
		],
	},
	'standing-arms-flinging': {
		name: 'Armschwingen',
		overview: 'Aufwärmübung für die Schultern: Beide gestreckten Arme schwingen über den Kopf und am Körper vorbei nach hinten.',
		instructions: [
			'Stelle dich hüftbreit und aufrecht hin, die Arme gestreckt an den Seiten.',
			'Schwinge beide Arme nach vorn und hoch über den Kopf.',
			'Lass sie an den Seiten vorbei und etwas hinter den Körper schwingen.',
			'Halte einen lockeren, gleichmässigen Rhythmus. Beginne klein und geh nicht ins Hohlkreuz.',
		],
	},
	'step-up-on-chair': {
		name: 'Step-Up auf Stuhl',
		overview: 'Step-Up auf den Stuhl für Quadrizeps, Gesäss und Balance – kein Gerät nötig.',
		instructions: [
			'Stelle einen stabilen Stuhl an eine Wand, damit er nicht wegrutscht. Stelle dich hüftbreit davor.',
			'Setze den ganzen rechten Fuss auf den Stuhl, drücke dich damit hoch und bringe den linken Fuss nach.',
			'Steige zuerst mit dem linken Fuss wieder ab und bremse dabei mit dem rechten Bein, dann folgt der rechte Fuss.',
			'Wiederhole und beginne jedes Mal mit dem anderen Bein.',
		],
	},
	'sumo-squat': {
		name: 'Sumo-Kniebeuge',
		overview: 'Breite Kniebeuge für Gesäss, Quadrizeps und innere Oberschenkel, verbessert Flexibilität und Balance.',
		instructions: [
			'Stelle die Füsse deutlich breiter als schulterbreit auf, die Zehen zeigen etwa 45 Grad nach aussen.',
			'Senke den Körper gerade zwischen den Beinen ab, die Brust oben, die Knie in Richtung der Zehen.',
			'Gehe so tief, bis die Oberschenkel parallel zum Boden sind oder so weit, wie die Fersen am Boden bleiben.',
			'Drücke dich mit dem ganzen Fuss hoch und spanne oben das Gesäss an.',
		],
	},
	'superman-row-towel': {
		name: 'Superman-Rudern mit Handtuch',
		overview: 'Ruderübung in Superman-Position mit Handtuch für Rücken, Schultern und Rumpf.',
		instructions: [
			'Lege dich auf den Bauch, die Arme nach vorn gestreckt, ein Handtuch straff zwischen den Händen.',
			'Hebe Arme, Brust und Beine ein wenig vom Boden. Schaue zum Boden, damit der Nacken lang bleibt.',
			'Ziehe das straffe Handtuch zur Brust und drücke die Schulterblätter zusammen.',
			'Strecke die Arme wieder und wiederhole. Lege alles ab, wenn der untere Rücken schmerzt.',
		],
	},
	'supination-bar-suspension-stretch': {
		name: 'Dehnung an der Stange im Untergriff',
		overview: 'Dehnung für Latissimus und Bizeps: Du hältst eine feste Stange im Untergriff und lehnst dich mit gestreckten Armen zurück.',
		instructions: [
			'Stelle dich vor eine feste Stange etwa auf Brusthöhe. Greife sie schulterbreit, die Handflächen zeigen nach oben.',
			'Lehne dich langsam zurück, bis die Arme gestreckt sind. Die Füsse bleiben flach am Boden, der Körper gerade.',
			'Halte 20–30 Sekunden und atme ruhig. Du spürst die Dehnung seitlich am Rücken und in den Oberarmen.',
			'Ziehe dich zurück in den Stand, bevor du loslässt.',
		],
	},
	'suspended-row': {
		name: 'Rudern am Schlingentrainer',
		overview: 'Rudern am Schlingentrainer für Rücken, Arme und Rumpf, fördert Oberkörperkraft und Haltung.',
		instructions: [
			'Stehe den Schlingen gegenüber, greife die Griffe und lehne dich zurück, Füsse schulterbreit, Körper leicht schräg.',
			'Ziehe die Brust zu den Griffen, Körper bleibt gerade, Rumpf angespannt.',
			'Halte oben kurz und drücke die Schulterblätter zusammen.',
			'Senke den Körper kontrolliert zurück und wiederhole.',
		],
	},
	'thoracic-bridge': {
		name: 'Thorakale Brücke',
		overview: 'Mobilitätsübung für Brustwirbelsäule, Schultern und Hüfte, verbessert Beweglichkeit und Haltung.',
		instructions: [
			'Drücke die Hüfte Richtung Decke, wölbe den Rücken und lasse den Kopf sanft nach hinten sinken – eine brückenartige Form.',
			'Drücke gleichzeitig die Brust nach oben und aussen und öffne den Brustkorb.',
			'Halte die Position einige Sekunden und atme gleichmässig.',
			'Senke den Körper kontrolliert zurück und wiederhole.',
		],
	},

	// ── Batch 5 (146–176) ──────────────────────────────────────────────
	'triceps-dips-floor': {
		name: 'Trizeps-Dips am Boden',
		overview: 'Trizeps-Dips ohne Gerät: Hände und Füsse stehen am Boden, die Hüfte ist angehoben.',
		instructions: [
			'Setze dich mit gebeugten Knien hin, die Füsse flach. Stütze die Hände hinter der Hüfte auf, die Finger zeigen zu den Füssen.',
			'Strecke die Arme und hebe die Hüfte vom Boden.',
			'Beuge die Ellbogen gerade nach hinten und senke dich, bis das Gesäss fast den Boden berührt.',
			'Drücke dich hoch, bis die Arme gestreckt sind.',
		],
	},
	'triceps-press': {
		name: 'Trizepsstrecken mit Eigengewicht',
		overview: 'Trizepsübung mit Eigengewicht und den Händen auf einer Bank oder Stange. Je weiter hinten die Füsse, desto schwerer.',
		instructions: [
			'Stütze die Hände schulterbreit auf die Kante einer Bank oder auf eine niedrige Stange. Gehe mit den Füssen zurück, bis der Körper eine gerade Linie bildet.',
			'Beuge nur die Ellbogen und senke den Kopf zu den Händen oder knapp darunter. Die Ellbogen zeigen nach vorn.',
			'Strecke die Arme und drücke dich zurück nach oben, der Körper bleibt in einer Linie.',
			'Leichter geht es mit einer höheren Stütze oder den Knien am Boden.',
		],
	},
	'two-legs-hammer-curl-towel': {
		name: 'Beidbeiniger Hammercurl mit Handtuch',
		overview: 'Hammercurl mit Handtuch für Bizeps, Unterarme und Griffkraft.',
		instructions: [
			'Lege eine Kurzhantel oder ein Gewicht in die Mitte des Handtuchs und halte es sicher.',
			'Halte die Ellbogen nah am Körper und hebe das Handtuch durch Beugen der Ellbogen zur Brust.',
			'Halte oben kurz und drücke den Bizeps an.',
			'Senke das Handtuch kontrolliert zurück und wiederhole.',
		],
	},
	'two-legs-reverse-biceps-curl-towel': {
		name: 'Beidbeiniger Reverse-Bizepscurl mit Handtuch',
		overview: 'Reverse-Bizepscurl mit Handtuch für Bizeps, Unterarme und Griffkraft.',
		instructions: [
			'Strecke die Arme auf Brusthöhe voll aus, Handtuch straff zwischen den Händen.',
			'Curle die Arme langsam zur Brust, Ellbogen bleiben still, ziehe das Handtuch zum Körper.',
			'Halte oben kurz und spanne den Bizeps an.',
			'Strecke die Arme kontrolliert zurück und wiederhole.',
		],
	},
	'v-up': {
		name: 'V-Up',
		overview: 'Bauchübung, die Rumpfmuskulatur, Balance und Flexibilität trainiert.',
		instructions: [
			'Lege dich auf den Rücken, die Beine gestreckt, die Arme über dem Kopf ausgestreckt.',
			'Hebe Beine und Oberkörper gleichzeitig und greife Richtung Zehen, sodass der Körper ein V bildet.',
			'Halte kurz und senke beides langsam ab. Arme und Beine stoppen knapp über dem Boden.',
			'Leichter: Beuge die Knie beim Hochkommen.',
		],
	},
	'walking-high-knees-lunge': {
		name: 'Gehender Ausfallschritt mit hohen Knien',
		overview: 'Gehender Ausfallschritt mit hohem Knie vor jedem Schritt. Trainiert Quadrizeps und Gesäss, wärmt die Hüfte auf und fordert das Gleichgewicht.',
		instructions: [
			'Stehe aufrecht. Ziehe das rechte Knie auf Hüfthöhe, der linke Arm schwingt nach vorn.',
			'Mache einen langen Schritt nach vorn und senke dich, bis beide Knie etwa 90 Grad gebeugt sind.',
			'Drücke dich mit dem vorderen Fuss ab und ziehe beim Aufstehen das linke Knie hoch.',
			'Gehe direkt in den nächsten Ausfallschritt und so weiter vorwärts.',
		],
	},
	'walking-lunge': {
		name: 'Gehender Ausfallschritt',
		overview: 'Gehender Ausfallschritt für Gesäss, Quadrizeps und hintere Oberschenkel, verbessert Balance und Kraft.',
		instructions: [
			'Mache einen Schritt nach vorn mit dem rechten Fuss und senke den Körper in einen Ausfallschritt. Rechtes Knie über dem Knöchel, linkes Knie schwebt über dem Boden.',
			'Drücke dich mit dem rechten Fuss ab und mache sofort den nächsten Schritt mit dem linken Fuss.',
			'Fahre vorwärts gehend fort und wechsle die Beine ab.',
			'Halte den Oberkörper aufrecht und den Rumpf angespannt.',
		],
	},
	'walking-on-incline-treadmill': {
		name: 'Gehen mit Steigung (Laufband)',
		overview: 'Gehen auf dem Laufband mit Steigung für erhöhte Kalorienverbrennung und Beinkraft.',
		instructions: [
			'Gehe zuerst langsam auf dem flachen Band und wärme dich einige Minuten auf.',
			'Erhöhe die Steigung schrittweise. Beginne mit 1–2 %; 5–7 % sind schon anstrengend. Wähle ein Tempo, das du halten kannst.',
			'Gehe aufrecht, den Blick nach vorn, und schwinge die Arme mit. Wenn du dich festhalten musst, senke Tempo oder Steigung.',
			'Senke am Ende Steigung und Tempo allmählich, bevor du absteigst.',
		],
	},
	'walking-on-treadmill': {
		name: 'Gehen (Laufband)',
		overview: 'Gelenkschonendes Gehen auf dem Laufband zur Verbesserung der Herz-Kreislauf-Fitness.',
		instructions: [
			'Starte das Band langsam und steigere das Tempo auf ein angenehmes Gehtempo.',
			'Gehe aufrecht in der Mitte des Bandes, den Blick nach vorn. Lass die Arme mitschwingen und nutze die Handläufe nur fürs Gleichgewicht.',
			'Werde am Ende allmählich langsamer und steige erst ab, wenn das Band steht.',
		],
	},
	'wall-sit': {
		name: 'Wandsitzen',
		overview: 'Isometrische Übung an der Wand für Quadrizeps, Gesäss und Waden, trainiert Beinkraft und Ausdauer.',
		instructions: [
			'Stelle dich mit dem Rücken flach an eine Wand, Füsse schulterbreit, etwa 60 cm von der Wand entfernt.',
			'Rutsche langsam an der Wand nach unten, beuge die Knie, bis die Oberschenkel parallel zum Boden sind und die Knie 90 Grad bilden.',
			'Drücke den Rücken fest an die Wand, Rumpf angespannt, Gewicht in den Fersen.',
			'Halte die Position für die gewünschte Dauer und rutsche dann langsam wieder hoch.',
		],
	},
	'wide-grip-pull-up': {
		name: 'Klimmzug im weiten Griff',
		overview: 'Klimmzug im weiten Griff für den Latissimus, verbessert Oberkörperkraft und Rückendefinition.',
		instructions: [
			'Hänge dich im Obergriff an eine Klimmzugstange, die Hände etwa anderthalbmal so breit wie die Schultern.',
			'Ziehe die Schulterblätter nach hinten unten und spanne den Rumpf an.',
			'Ziehe dich ohne Schwung hoch, bis das Kinn über der Stange ist.',
			'Senke dich langsam ab, bis die Arme gestreckt sind.',
		],
	},
	'wide-hand-push-up': {
		name: 'Breiter Liegestütz',
		overview: 'Liegestütz mit deutlich breiter als schulterbreit aufgesetzten Händen. Der Trizeps hilft weniger mit als bei enger Handstellung.',
		instructions: [
			'Beginne in der Liegestützposition, die Hände deutlich breiter als schulterbreit, der Körper von Kopf bis Fersen in einer Linie.',
			'Senke dich mit den Ellbogen nach aussen, bis die Brust knapp über dem Boden ist.',
			'Drücke dich hoch, bis die Arme fast gestreckt sind. Wenn die Schultern schmerzen, setze die Hände enger.',
		],
	},
	'wrist-circles': {
		name: 'Handgelenkkreisen',
		overview: 'Handgelenkkreisen zur Verbesserung der Flexibilität und Vorbeugung von Handgelenkverletzungen.',
		instructions: [
			'Mache eine Faust mit beiden Händen, Daumen um die Finger geschlossen.',
			'Beginne die Handgelenke langsam im Uhrzeigersinn zu kreisen.',
			'Führe die Bewegung etwa 30 Sekunden fort und wechsle dann die Richtung.',
			'Wiederhole für die gewünschte Anzahl Sätze.',
		],
	},
	'wrist-extension-articulations': {
		name: 'Handgelenkstreckung',
		overview: 'Heben des Handrückens mit einem leichten Gewicht. Kräftigt die Handgelenkstrecker oben am Unterarm.',
		instructions: [
			'Halte eine leichte Kurzhantel, die Handfläche zeigt nach unten. Beuge den Ellbogen auf 90 Grad oder lege den Unterarm auf einen Tisch, die Hand ragt über die Kante.',
			'Hebe langsam den Handrücken. Der Unterarm bewegt sich nicht.',
			'Halte einige Sekunden und senke ihn dann langsam ab.',
			'Mache alle Wiederholungen und wechsle dann die Hand.',
		],
	},
	'wrist-flexion-articulations': {
		name: 'Handgelenkbeugung',
		overview: 'Beugen des Handgelenks nach oben mit einem leichten Gewicht. Kräftigt die Handgelenkbeuger an der Innenseite des Unterarms.',
		instructions: [
			'Halte eine leichte Kurzhantel, die Handfläche zeigt nach oben. Beuge den Ellbogen auf 90 Grad oder lege den Unterarm auf einen Tisch, die Hand ragt über die Kante.',
			'Beuge das Handgelenk langsam nach oben. Der Unterarm bewegt sich nicht.',
			'Halte einige Sekunden und senke es dann langsam ab.',
			'Mache alle Wiederholungen und wechsle dann die Hand.',
		],
	},

	// ── Matched exercises (overview only) ──────────────────────────
	'bench-press-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Klassische Kraftübung für Brust, Schultern und Trizeps, fördert die Oberkörpermuskulatur.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'bulgarian-split-squat-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Einbeinige Kniebeuge für Quadrizeps, Gesäss und hintere Oberschenkel, verbessert Balance und Mobilität.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'calf-raise-standing': {
		name: '',  // uses static exercises.ts name
		overview: 'Wadenheben auf einer Stufe mit einer Kurzhantel, für kräftige Waden über den vollen Bewegungsumfang.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'chest-dip': {
		name: '',  // uses static exercises.ts name
		overview: 'Kraftübung für Brustmuskulatur, Trizeps und vordere Schultern.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'chin-up': {
		name: '',  // uses static exercises.ts name
		overview: 'Effektive Oberkörperübung für Rücken, Schultern und Arme, verbessert Kraft und Muskeldefinition.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'crunch': {
		name: '',  // uses static exercises.ts name
		overview: 'Bauchübung zur Stärkung der Bauchmuskulatur und Verbesserung der Rumpfstabilität.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'dumbbell-row': {
		name: '',  // uses static exercises.ts name
		overview: 'Einarmiges Rudern mit Kurzhantel und Bank als Stütze für Rücken, hintere Schultern und Arme.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'front-raise-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Frontheben mit Kurzhantel für die vorderen Deltamuskeln und Schulterstabilität.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'goblet-squat-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kniebeuge mit einer Kurzhantel vor der Brust. Sie trainiert Quadrizeps und Gesäss, und das Gewicht vorn hilft dir, aufrecht zu bleiben.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hip-thrust-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kraftübung für Gesäss und hintere Oberschenkel, verbessert Sprintkraft und Sprungkraft.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hyperextension': {
		name: 'Hyperextension',
		overview: 'Kräftigt den unteren Rücken, Gesäss und hintere Oberschenkel, verbessert Haltung und Rückengesundheit.',
		instructions: [
			'Lege die Oberschenkel auf das Polster der Hyperextensionsbank und fixiere die Fersen.',
			'Kreuze die Arme vor der Brust oder lege die Hände hinter den Kopf.',
			'Beuge dich mit flachem Rücken in der Hüfte und senke den Oberkörper, bis du eine leichte Dehnung in den hinteren Oberschenkeln spürst.',
			'Hebe den Oberkörper, bis er mit den Beinen eine Linie bildet, und spanne das Gesäss an. Nicht weiter.',
			'Senke dich langsam ab und wiederhole.',
		],
	},
	'jump-rope': {
		name: '',  // uses static exercises.ts name
		overview: 'Vielseitiges Ganzkörpertraining mit Seil, verbessert Ausdauer, Koordination und Kalorienverbrennung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'lateral-raise-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Seitheben mit Kurzhantel für die Deltamuskeln, fördert Schulterbreite und -stabilität.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'lunge-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Ausfallschritt mit Kurzhantel für Quadrizeps, Gesäss und hintere Oberschenkel, verbessert Balance.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'overhead-press-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Überkopfdrücken mit zwei Kurzhanteln, sitzend oder stehend. Trainiert die vorderen Schultern, seitliche Schultern und Trizeps helfen mit.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'plank': {
		name: '',  // uses static exercises.ts name
		overview: 'Statische Halteübung für Bauchmuskeln, Rücken und Hüfte, verbessert Rumpfstabilität und Haltung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'pull-up': {
		name: '',  // uses static exercises.ts name
		overview: 'Grundlegende Zugübung im Obergriff für Rücken, Arme und Schultern, verbessert Oberkörperkraft und Ausdauer.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'push-up': {
		name: '',  // uses static exercises.ts name
		overview: 'Vielseitige Eigengewichtübung für Brust, Schultern, Trizeps und Rumpf.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'reverse-fly-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Reverse Flys mit Kurzhantel für die hintere Schulter und obere Rückenmuskulatur.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'romanian-deadlift-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Trainiert unteren Rücken, Gesäss und hintere Oberschenkel, verbessert Kraft und Muskeldefinition.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'russian-twist': {
		name: '',  // uses static exercises.ts name
		overview: 'Rumpfdrehung im Sitzen für die schrägen Bauchmuskeln, mit oder ohne Gewicht.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'skullcrusher-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Trizepsübung mit Kurzhanteln im Liegen auf einer Bank. Nur die Ellbogen bewegen sich.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'tricep-dip': {
		name: '',  // uses static exercises.ts name
		overview: 'Dips am Barren mit Eigengewicht für den Trizeps, unterstützt von vorderer Schulter und Brust.',
		instructions: [],  // uses static exercises.ts instructions
	},

	// ── Static-only exercises (overview only) ────────────────────────
	'ab-wheel-rollout': {
		name: '',  // uses static exercises.ts name
		overview: 'Rumpfübung mit dem Bauchroller: Die Bauchmuskeln verhindern, dass der Rücken beim Vorrollen durchhängt.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'bench-press-close-grip-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Bankdrücken mit engem Griff, das den Fokus von der Brust auf den Trizeps verlagert.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'bench-press-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Bankdrücken für Brust, vordere Schultern und Trizeps mit unabhängiger Armbewegung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'bent-over-row-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Rudern in vorgebeugter Position für Latissimus, Trapezius und hintere Schultern.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'bicep-curl-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Bizepscurl für Armkraft und -aufbau.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'bicep-curl-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Bizepscurl mit unabhängiger Armbewegung für ausgeglichene Entwicklung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'cable-crossover': {
		name: '',  // uses static exercises.ts name
		overview: 'Kabelübung, die die Griffe zusammenführt, um die Brust mit konstanter Spannung zu isolieren.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'cable-crunch': {
		name: '',  // uses static exercises.ts name
		overview: 'Kniender Kabel-Crunch für die Bauchmuskulatur mit einstellbarem Widerstand.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'cable-curl': {
		name: '',  // uses static exercises.ts name
		overview: 'Kabel-Bizepscurl mit konstanter Spannung über den gesamten Bewegungsumfang.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'calf-raise-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Maschinelles Wadenheben für Gastrocnemius und Soleus.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'chest-fly-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Fliegende auf der Flachbank zur Isolation der Brustmuskulatur.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'clean-and-press-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Zusammengesetzte Langhantel-Übung aus Umsetzen und Überkopfdrücken für Ganzkörperkraft.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'concentration-curl-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Einarmiger Kurzhantel-Curl im Sitzen für strikte Bizeps-Isolation.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'cycling-indoor': {
		name: '',  // uses static exercises.ts name
		overview: 'Stationäres Radfahren für Ausdauer und Beinkonditionierung mit einstellbarer Intensität.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'cycling-outdoor': {
		name: '',  // uses static exercises.ts name
		overview: 'Radfahren im Freien für Herz-Kreislauf-Fitness, Beinkraft und Ausdauer.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'deadlift-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Grundlegende Langhantel-Übung für die gesamte hintere Kette und Ganzkörperkraft.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'decline-bench-press-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Negativbankdrücken mit Fokus auf die untere Brust, Trizeps und vordere Schultern.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'decline-crunch': {
		name: '',  // uses static exercises.ts name
		overview: 'Bauchpressen auf der Negativbank für erhöhten Widerstand und Fokus auf die obere Bauchmuskulatur.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'elliptical': {
		name: '',  // uses static exercises.ts name
		overview: 'Gelenkschonendes Ganzkörper-Cardio auf dem Crosstrainer.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'face-pull-cable': {
		name: '',  // uses static exercises.ts name
		overview: 'Kabelübung für hintere Schultern, Trapezius und Rotatorenmanschette zur Schultergesundheit.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'farmers-walk': {
		name: '',  // uses static exercises.ts name
		overview: 'Trageübung mit Gewichten für Griffkraft, Rumpfstabilität und Ganzkörperkonditionierung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'flat-leg-raise': {
		name: '',  // uses static exercises.ts name
		overview: 'Beinheben im Liegen für die untere Bauchmuskulatur und Hüftbeuger.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'front-squat-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Kniebeuge mit Frontrack-Position für Quadrizeps und Rumpf.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hack-squat-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Maschinengestützte Kniebeuge-Variante für den Quadrizeps mit Rückenunterstützung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hammer-curl-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Curl mit Neutralgriff für Bizeps, Brachialis und Unterarme.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hanging-leg-raise': {
		name: '',  // uses static exercises.ts name
		overview: 'Hängendes Beinheben für die untere Bauchmuskulatur und Hüftbeuger.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'hiking': {
		name: '',  // uses static exercises.ts name
		overview: 'Outdoor-Ausdaueraktivität für Beinkraft und Fitness auf abwechslungsreichem Gelände.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'incline-bench-press-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Schrägbankdrücken für die obere Brust, vordere Schultern und Trizeps.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'incline-bench-press-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Schrägbankdrücken für die obere Brust und vordere Schultern.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'incline-row-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Rudern auf der Schrägbank für strikte Isolation des oberen Rückens.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'kickback-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Kickback für den Trizeps durch Armstreckung hinter dem Körper.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'lat-pulldown-cable': {
		name: '',  // uses static exercises.ts name
		overview: 'Zugübung am Kabel für Latissimus und oberen Rücken, eine gute Vorstufe zum Klimmzug.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'lateral-raise-cable': {
		name: '',  // uses static exercises.ts name
		overview: 'Kabel-Seitheben für die seitliche Schultermuskulatur.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'leg-curl-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Maschinenübung zur Isolation der hinteren Oberschenkel durch Kniebeugung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'leg-extension-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Maschinenübung zur Isolation des Quadrizeps durch Kniestreckung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'leg-press-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Maschinenbeinpresse für Quadrizeps, Gesäss und hintere Oberschenkel mit geführtem Widerstand.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'nordic-hamstring-curl': {
		name: '',  // uses static exercises.ts name
		overview: 'Exzentrische Körpergewichtsübung zur intensiven Stärkung der hinteren Oberschenkel und Verletzungsprävention.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'overhead-press-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Überkopfdrücken für vordere Schultern, Trizeps und obere Brust.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'overhead-tricep-extension-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Überkopfextension für den langen Trizepskopf.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'preacher-curl-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Curl auf der Scottbank zur Isolation des Bizeps ohne Schwung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'romanian-deadlift-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Hüftbeuge mit der Langhantel und fast gestreckten Beinen, für hintere Oberschenkel, Gesäss und unteren Rücken.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'rowing-machine': {
		name: '',  // uses static exercises.ts name
		overview: 'Rudergerät-Ganzkörper-Cardio für Rücken, Beine und Arme in einer Zugbewegung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'rowing-outdoor': {
		name: '',  // uses static exercises.ts name
		overview: 'Rudern auf dem Wasser für Ganzkörper-Ausdauer und Oberkörper-Zugkraft.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'running': {
		name: '',  // uses static exercises.ts name
		overview: 'Ausdauertraining für Herz-Kreislauf-Fitness, Beinkraft und allgemeine Kondition.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'seated-row-cable': {
		name: '',  // uses static exercises.ts name
		overview: 'Kabelrudern im Sitzen für den mittleren Rücken, Latissimus und hintere Schultern.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'shrug-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Schulterheben für den oberen Trapezius.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'shrug-dumbbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Kurzhantel-Schulterheben für den oberen Trapezius mit unabhängiger Armbewegung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'skullcrusher-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Liegende Langhantel-Trizepsextension, bei der die Stange zur Stirn abgesenkt wird.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'squat-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Grundlegende Langhantel-Kniebeuge für Quadrizeps, Gesäss und hintere Oberschenkel.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'stair-climber': {
		name: '',  // uses static exercises.ts name
		overview: 'Cardiogerät, das Treppensteigen simuliert, für Beinkraft und Ausdauer.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'swimming': {
		name: '',  // uses static exercises.ts name
		overview: 'Gelenkschonendes Ganzkörper-Ausdauertraining für Kraft, Ausdauer und Beweglichkeit.',
		instructions: [],  // uses static exercises.ts instructions
	},
	't-bar-row': {
		name: '',  // uses static exercises.ts name
		overview: 'Langhantel-Rudern mit Landmine-Aufbau für Latissimus und mittleren Rücken mit schweren Gewichten.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'tricep-pushdown-cable': {
		name: '',  // uses static exercises.ts name
		overview: 'Kabel-Trizepsdrücken für Armdefinition und Druckkraft.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'upright-row-barbell': {
		name: '',  // uses static exercises.ts name
		overview: 'Zug mit der Langhantel am Körper entlang bis zur oberen Brust, für seitliche Schultern und oberen Trapezmuskel.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'walking': {
		name: '',  // uses static exercises.ts name
		overview: 'Gelenkschonendes Ausdauertraining für allgemeine Gesundheit und aktive Erholung.',
		instructions: [],  // uses static exercises.ts instructions
	},
	'jump-split-dumbbell': {
		name: '',
		overview: 'Sprung-Ausfallschritt mit Kurzhanteln und Beinwechsel in der Luft. Er trainiert die Explosivkraft von Quadrizeps und Gesäss; nimm leichte Gewichte.',  // uses static exercises.ts name
		instructions: [],  // uses static exercises.ts instructions
	},
};
