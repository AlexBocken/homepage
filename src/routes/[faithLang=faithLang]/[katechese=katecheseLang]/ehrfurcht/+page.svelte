<script>
	import KatecheseArticle from '#lib/components/faith/KatecheseArticle.svelte';
	import ScriptureRef from '#lib/components/faith/bible/ScriptureRef.svelte';
	import CccRef from '#lib/components/faith/ccc/CccRef.svelte';
	import { ZWEITES_GEBOT } from '#lib/components/faith/KatecheseSeries.svelte';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import Ban from '@lucide/svelte/icons/ban';
	import BellRing from '@lucide/svelte/icons/bell-ring';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Box from '@lucide/svelte/icons/box';
	import Brain from '@lucide/svelte/icons/brain';
	import Castle from '@lucide/svelte/icons/castle';
	import Crown from '@lucide/svelte/icons/crown';
	import DoorOpen from '@lucide/svelte/icons/door-open';
	import Fish from '@lucide/svelte/icons/fish';
	import Flame from '@lucide/svelte/icons/flame';
	import Grape from '@lucide/svelte/icons/grape';
	import Hand from '@lucide/svelte/icons/hand';
	import HandHeart from '@lucide/svelte/icons/hand-heart';
	import Heart from '@lucide/svelte/icons/heart';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import MessageSquareQuote from '@lucide/svelte/icons/message-square-quote';
	import Minimize2 from '@lucide/svelte/icons/minimize-2';
	import Scale from '@lucide/svelte/icons/scale';
	import Shield from '@lucide/svelte/icons/shield';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Sprout from '@lucide/svelte/icons/sprout';
	import Sun from '@lucide/svelte/icons/sun';
	import TreeDeciduous from '@lucide/svelte/icons/tree-deciduous';
	import Zap from '@lucide/svelte/icons/zap';

	const tocItems = [
		{ id: 'schrift', short: 'Gottesfurcht in der Schrift', href: '#schrift' },
		{ id: 'stufen', short: 'Die drei Stufen', href: '#stufen' },
		{ id: 'stufe-1', short: 'Gerechtigkeit', href: '#stufe-1', group: 'Die drei Stufen' },
		{ id: 'stufe-2', short: 'Majestät', href: '#stufe-2', group: 'Die drei Stufen' },
		{ id: 'stufe-3', short: 'Liebe', href: '#stufe-3', group: 'Die drei Stufen' },
		{ id: 'unerschrocken', short: 'Unerschrockenheit', href: '#unerschrocken' }
	];

	// Sir 1, 11–21 — was die Gottesfurcht für die Weisheit ist.
	const weisheit = [
		{ wort: 'Anfang', Icon: Sprout, bild: 'schon im Mutterschoss gebildet' },
		{ wort: 'Fülle', Icon: Grape, bild: 'sättigt mit ihren Früchten' },
		{ wort: 'Krone', Icon: Crown, bild: 'lässt Heil und blühende Gesundheit spriessen' },
		{ wort: 'Wurzel', Icon: TreeDeciduous, bild: 'ihre Zweige sind ein langes Leben' }
	];

	// Die drei Stufen der Gottesfurcht — sie wandelt sich mit dem Wachstum in der Liebe.
	const stufen = [
		{ n: 1, id: 'stufe-1', ordinal: 'Erste Stufe', gedanke: 'Gerechtigkeit', Icon: Scale, furcht: 'knechtische Furcht', kurz: 'jede Sünde verdient eine gerechte Strafe', tone: 'c-red' },
		{ n: 2, id: 'stufe-2', ordinal: 'Zweite Stufe', gedanke: 'Majestät', Icon: Crown, furcht: 'heiliges Entsetzen', kurz: 'die gewaltige Distanz zwischen Schöpfer und Geschöpf', tone: 'c-blue' },
		{ n: 3, id: 'stufe-3', ordinal: 'Dritte Stufe', gedanke: 'Liebe', Icon: Heart, furcht: 'heilige Ehrfurcht', kurz: 'die kindliche Furcht, den Geliebten zu verletzen', tone: 'c-gold' }
	];

	// Funktion der knechtischen Furcht.
	const funktion = [
		{ name: 'vorbereitend', Icon: Hourglass },
		{ name: 'aufrüttelnd', Icon: BellRing },
		{ name: 'schützend', Icon: Shield }
	];

	// Zeugen des heiligen Schauers in der Heiligen Schrift.
	const zeugen = [
		{ id: 'jakob', name: 'Jakob', Icon: DoorOpen, ref: 'Gen 28', wort: '„Wie schauerlich ist doch dieser Ort!"' },
		{ id: 'moses', name: 'Moses', Icon: Flame, ref: 'Ex 3; 34', wort: '„Tritt nicht näher heran!"' },
		{ id: 'david', name: 'David', Icon: Box, ref: '2 Sam 6', wort: '„Wie soll da die Lade des Herrn zu mir kommen?"' },
		{ id: 'isaias', name: 'Isaias', Icon: Sparkles, ref: 'Is 6; 2', wort: '„Heilig, heilig, heilig"' },
		{ id: 'petrus', name: 'Petrus', Icon: Fish, ref: 'Lk 5', wort: '„Geh weg von mir, Herr"' }
	];

	// Theotimus XI, 16 — Wachstum der Furcht innerhalb der Liebe.
	const liebesFurcht = [
		{ name: 'Furcht der Anfänger', liebe: 'aus einer noch zarten, schwachen, erst beginnenden Liebe', grad: 1 },
		{ name: 'kindliche Furcht', liebe: 'aus einer festen, widerstandsfähigen, bereits nach Vollkommenheit strebenden Liebe', grad: 2 },
		{ name: 'bräutliche Furcht', liebe: 'die Furcht einer bereits erlangten Höhe und Vollendung der Liebe', grad: 3 }
	];

	// Was die Kinder dieser Welt fürchten.
	const sorgenUm = ['Gesundheit', 'materiellen Wohlstand', 'die Gunst der Menschen'];
	const angstVor = ['Krankheit', 'Unglück', 'Misserfolg', 'Schicksalsschläge', 'Mobbing …'];

	// Bilder des Vertrauens aus den folgenden Schriftworten.
	const zuflucht = [
		{ bild: 'Helfer', Icon: Hand, wort: 'Der Herr ist für mich als mein Helfer', ref: 'Ps 118' },
		{ bild: 'beim Namen gerufen', Icon: HandHeart, wort: 'rufe dich beim Namen, mein bist du', ref: 'Is 43' },
		{ bild: 'Licht', Icon: Sun, wort: 'Der Herr ist mein Licht und mein Heil', ref: 'Ps 27' },
		{ bild: 'Burg', Icon: Castle, wort: 'Meine Zuflucht und meine Burg', ref: 'Ps 91' },
		{ bild: 'Schild', Icon: Shield, wort: 'Schild und Schutz ist seine Treue', ref: 'Ps 91' },
		{ bild: 'Schatz im Himmel', Icon: Heart, wort: 'wo euer Schatz ist, da wird auch euer Herz sein', ref: 'Lk 12' }
	];
</script>

<KatecheseArticle
	slug="ehrfurcht"
	title="Exkurs: Ehrfurcht"
	metaDescription="Exkurs zum zweiten Gebot: die Gottesfurcht in der Heiligen Schrift, ihre drei Stufen — Gerechtigkeit, Majestät, Liebe — und die Unerschrockenheit der Gerechten. Katechese nach P. Martin Ramm FSSP"
	headline="Exkurs: Ehrfurcht"
	description="Exkurs zum zweiten Gebot Gottes — die Gottesfurcht in der Heiligen Schrift, ihre drei Stufen (Gerechtigkeit, Majestät, Liebe) und die Unerschrockenheit der Gerechten. Aufbereitung des Glaubenskurses (3. Hauptteil) von P. Martin Ramm FSSP."
	about="Gottesfurcht"
	crumbName="Exkurs: Ehrfurcht"
	eyebrow="Zweites Gebot"
	heading="Exkurs: Ehrfurcht"
	{tocItems}
	series={{ gebot: 'Das zweite Gebot', parts: ZWEITES_GEBOT, current: 4 }}
>
	<p class="lead">Die Heilige Schrift misst der Gottesfurcht grundlegende Bedeutung bei.</p>

	<!-- ============ I — GOTTESFURCHT IN DER SCHRIFT ============ -->
	<section class="topic c-blue" id="schrift">
		<div class="topic-head">
			<span class="topic-badge"><BookOpen size={24} strokeWidth={1.9} /></span>
			<h2>Gottesfurcht in der Schrift</h2>
		</div>
		<p>Viermal sagt der Weisheitslehrer Sirach, was die Furcht des Herrn für die Weisheit ist:</p>
		<div class="weisheit">
			{#each weisheit as w (w.wort)}
				<div class="weisheit-card">
					<span class="weisheit-icon"><w.Icon size={22} strokeWidth={1.8} /></span>
					<span class="weisheit-pre">Der Weisheit</span>
					<span class="weisheit-wort">{w.wort}</span>
					<span class="weisheit-bild">{w.bild}</span>
				</div>
			{/each}
		</div>
		<blockquote class="quote-scripture">
			<p>
				Die Furcht des Herrn ist Ehre und Ruhm, ist Herrlichkeit und ein prachtvoller Kranz.<br />
				Die Furcht des Herrn erquickt das Herz, gibt Frohsinn, Freude und langes Leben.<br />
				Dem Gottesfürchtigen geht es am Ende gut, und am Tag seines Todes wird er gepriesen.<br />
				Der Weisheit Anfang ist die Gottesfurcht, und mit den Treuen ward sie schon im Mutterschoss gebildet. (…)<br />
				Der Weisheit Fülle ist die Furcht des Herrn, sie sättigt sie mit ihren Früchten überreich. (…)<br />
				Der Weisheit Krone ist die Furcht des Herrn, lässt Heil und blühende Gesundheit spriessen.<br />
				Verstand und einsichtsvolles Wesen giesst sie aus und mehrt die Ehre aller, die an sie sich halten.<br />
				Der Weisheit Wurzel ist die Furcht des Herrn, und ihre Zweige sind ein langes Leben.<br />
				Die Furcht des Herrn hält Sünden fern; wer in ihr bleibt, der wendet ab den Zorn.
			</p>
			<cite><ScriptureRef reference="Sir 1, 11-21" /></cite>
		</blockquote>

		<div class="fork">
			<div class="fork-side good">
				<span class="fork-icon"><Sprout size={20} strokeWidth={1.9} /></span>
				<span class="fork-from">Gottesfurcht</span>
				<span class="fork-arrow"><ArrowRight size={16} /></span>
				<span class="fork-to">Anfang der Weisheit</span>
			</div>
			<div class="fork-side bad">
				<span class="fork-icon"><Ban size={20} strokeWidth={1.9} /></span>
				<span class="fork-from">Verlust der Gottesfurcht</span>
				<span class="fork-arrow"><ArrowRight size={16} /></span>
				<span class="fork-to">Beginn jeder Torheit</span>
			</div>
		</div>
		<p>Gottesfurcht ist der Anfang der Weisheit (z. B. <ScriptureRef reference="Spr 9, 10" />). Entsprechend beginnt jede Torheit mit dem Verlust der Gottesfurcht.</p>
		<p class="callout-key">Wer die Hoheit Gottes verharmlost, nimmt Gott nicht ernst. Eine Religion, die sich der Gottesfurcht entledigt, gibt sich selbst auf.</p>
	</section>

	<!-- ============ II — DIE DREI STUFEN ============ -->
	<section class="topic c-blue" id="stufen">
		<div class="topic-head">
			<span class="topic-badge"><ArrowUp size={24} strokeWidth={1.9} /></span>
			<h2>Die drei Stufen der Gottesfurcht</h2>
		</div>
		<p>Die Gottesfurcht ist vielschichtig. Sie wandelt sich mit dem Wachstum in der Liebe. Jede Stufe kommt aus dem Gedanken an eine andere Seite Gottes:</p>

		<ol class="stairs">
			{#each stufen as s (s.n)}
				<li class="stair {s.tone}" style:--n={s.n}>
					<a class="stair-link" href={`#${s.id}`}>
						<span class="stair-top">
							<span class="stair-icon"><s.Icon size={22} strokeWidth={1.9} /></span>
							<span class="stair-ordinal">{s.ordinal}</span>
						</span>
						<span class="stair-pre">die göttliche</span>
						<span class="stair-gedanke">{s.gedanke}</span>
						<span class="stair-furcht">{s.furcht}</span>
						<span class="stair-kurz">{s.kurz}</span>
					</a>
				</li>
			{/each}
		</ol>
		<p class="stairs-axis" aria-hidden="true">
			<span>Wachstum in der Liebe</span>
			<ArrowRight size={14} />
		</p>
	</section>

	<!-- ============ III — ERSTE STUFE ============ -->
	<section class="topic c-red" id="stufe-1">
		<div class="topic-head">
			<span class="topic-badge">1</span>
			<div>
				<p class="topic-eyebrow">Erste Stufe &middot; aus dem Gedanken an die göttliche</p>
				<h2>Gerechtigkeit</h2>
			</div>
		</div>
		<p>Auf der <strong>ersten Stufe</strong> der Gottesfurcht wird dem Menschen bewusst, dass das Gute oder Böse, das er tut, Konsequenzen hat und dass jede Sünde eine gerechte Strafe verdient. Sie ähnelt der Furcht des Sklaven vor der Rute seines Herrn. Darum heisst sie in der Tradition auch <strong>knechtische Furcht</strong>.</p>
		<p>Sie kann dem Menschen nützlich sein, denn sie hat eine vorbereitende, aufrüttelnde und schützende Funktion:</p>
		<div class="triad">
			{#each funktion as f (f.name)}
				<div class="triad-node">
					<span class="triad-icon"><f.Icon size={20} /></span>
					<span class="triad-name">{f.name}</span>
				</div>
			{/each}
		</div>
		<blockquote class="quote-scripture">
			<p>Wer also meint, er stehe, der sehe zu, dass er nicht falle.</p>
			<cite><ScriptureRef reference="1 Kor 10, 12" /></cite>
		</blockquote>
		<blockquote class="quote-saint">
			<p>Die knechtische Furcht stachelt für gewöhnlich zuerst unser Herz an; doch wird sie nicht im Herzen gelassen, sondern in dem Masse, als die Tugenden sich in die Seele niederlassen, scheidet die knechtische und Mietlingsfurcht aus. Der Lieblingsjünger sagt ja: ‚Vollkommene Liebe verdrängt die Furcht' (<ScriptureRef reference="1 Joh 4, 18" />).</p>
			<cite>Franz von Sales, Theotimus XI, 16, 3 f.</cite>
		</blockquote>
	</section>

	<!-- ============ IV — ZWEITE STUFE ============ -->
	<section class="topic c-blue" id="stufe-2">
		<div class="topic-head">
			<span class="topic-badge">2</span>
			<div>
				<p class="topic-eyebrow">Zweite Stufe &middot; aus dem Gedanken an die göttliche</p>
				<h2>Majestät</h2>
			</div>
		</div>
		<p>Auf der <strong>zweiten Stufe</strong> verspürt der Mensch die gewaltige Distanz zwischen Schöpfer und Geschöpf. Beim Offenbarwerden Gottes befällt den Menschen ein Gottesschauer, und er empfindet heiliges Entsetzen.</p>

		<figure class="mysterium">
			<span class="mysterium-head">mysterium</span>
			<div class="mysterium-pair">
				<div class="mysterium-side tremendum">
					<span class="mysterium-icon"><Zap size={20} strokeWidth={1.9} /></span>
					<span class="mysterium-la">tremendum</span>
					<span class="mysterium-de">lässt uns erzittern</span>
				</div>
				<span class="mysterium-et">et</span>
				<div class="mysterium-side fascinosum">
					<span class="mysterium-icon"><Sparkles size={20} strokeWidth={1.9} /></span>
					<span class="mysterium-la">fascinosum</span>
					<span class="mysterium-de">fasziniert uns</span>
				</div>
			</div>
			<figcaption>Gott ist ein <em>mysterium tremendum et fascinosum</em> (Rudolf Otto), d. h. ein Geheimnis, das uns zugleich erzittern lässt und fasziniert.</figcaption>
		</figure>

		<blockquote class="quote-church">
			<p>Angesichts der geheimnisvollen und faszinierenden Gegenwart Gottes wird der Mensch seiner Kleinheit inne.</p>
			<cite><CccRef n={208} /></cite>
		</blockquote>

		<blockquote class="quote-saint">
			<p>[Der Heilige Geist] reisst … im Menschen den Abgrund seines Nichts auf und lässt den Schauernden hineinschauen und ihn seine Ohnmacht erleben, aber nur damit der unendlich grössere Abgrund der Erbarmungen Gottes ihn ausfüllen soll.</p>
			<cite>Schamoni, Die Gaben des Heiligen Geistes, Schöningh-Verlag Paderborn 1960, S. 25</cite>
		</blockquote>
		<p class="callout-key">Wer die Hoheit Gottes und unsere allergrösste Abhängigkeit von ihm lebhaft erfasst, wird niederfallen und anbeten.</p>

		<h3 id="zeugen">Zeugen des heiligen Schauers</h3>
		<ol class="zeugen">
			{#each zeugen as z (z.id)}
				<li>
					<a class="zeugen-link" href={`#${z.id}`}>
						<span class="zeugen-icon"><z.Icon size={18} strokeWidth={1.9} /></span>
						<span class="zeugen-name">{z.name}</span>
						<span class="zeugen-wort">{z.wort}</span>
						<span class="zeugen-ref">{z.ref}</span>
					</a>
				</li>
			{/each}
		</ol>

		<div class="zeuge" id="jakob">
			<h4 class="zeuge-head"><span class="zeuge-icon"><DoorOpen size={16} /></span>Jakob</h4>
			<blockquote class="quote-scripture">
				<p>Jakob erwachte aus seinem Schlafe und sprach: ‚Fürwahr, der Herr ist an diesem Ort, und ich wusste es nicht!' Er ängstigte sich und sprach: ‚Wie schauerlich ist doch dieser Ort [<em>terribilis est locus iste</em>]! Hier ist nichts anderes als Gottes Haus; und hier ist des Himmels Pforte.'</p>
				<cite><ScriptureRef reference="Gen 28, 16f." /></cite>
			</blockquote>
		</div>

		<div class="zeuge" id="moses">
			<h4 class="zeuge-head"><span class="zeuge-icon"><Flame size={16} /></span>Moses</h4>
			<blockquote class="quote-scripture">
				<p>Da rief Gott mitten aus dem Dornbusch und sprach: ‚Moses! Moses!' Da antwortete er: ‚Hier bin ich!' Und er sprach: ‚Tritt nicht näher heran! Ziehe deine Schuhe von deinen Füssen; denn der Ort, auf dem du stehst, ist heiliger Boden!' Er fuhr fort: ‚Ich bin der Gott deines Vaters, der Gott Abrahams, der Gott Isaaks und der Gott Jakobs!' Moses verhüllte sein Antlitz, denn er fürchtete sich, Gott anzublicken.</p>
				<cite><ScriptureRef reference="Ex 3, 4-6" /></cite>
			</blockquote>
			<blockquote class="quote-scripture">
				<p>Moses stieg vom Berge Sinai herab, und die beiden Gesetzestafeln waren beim Abstieg vom Berge in seiner Hand. Moses aber wusste nicht, dass seine Gesichtshaut durch die Unterredung mit Gott strahlend geworden war. Aaron und die Israeliten sahen, wie seine Gesichtshaut strahlend geworden war. Sie fürchteten sich daher, ihm zu nahen. Moses aber rief ihnen zu; da kamen Aaron und alle Fürsten der Gemeinde zurück, und Moses redete mit ihnen. Danach kamen auch alle übrigen Israeliten näher heran; er richtete an sie alle Befehle aus, die der Herr ihm auf dem Berge Sinai gegeben hatte. Moses führte das Gespräch mit ihnen zu Ende. Darauf legte er eine Hülle über sein Gesicht. Wenn Moses zur Unterredung vor den Herrn trat, nahm er die Hülle bis zu seinem Fortgehen wieder ab. Er ging dann hinaus und redete zu den Israeliten, was ihm aufgetragen worden war. Sobald nun die Israeliten sahen, dass die Gesichtshaut des Moses strahlte, legte Moses wiederum die Hülle vor sein Antlitz, bis er von neuem zur Unterredung vor den Herrn trat.</p>
				<cite><ScriptureRef reference="Ex 34, 29-35" /></cite>
			</blockquote>
			<p class="aside-note">Wenn schon der Abglanz der göttlichen Herrlichkeit auf dem Antlitz des Moses so herrlich war, wie furchtbar und herrlich muss dann Gott selbst sein (vgl. <ScriptureRef reference="2 Kor 3, 7-11" />)!</p>
		</div>

		<div class="zeuge" id="david">
			<h4 class="zeuge-head"><span class="zeuge-icon"><Box size={16} /></span>David</h4>
			<blockquote class="quote-scripture">
				<p>Man lud die Lade Gottes auf einen neuen Wagen, nachdem man sie aus dem Haus Abinadabs geholt hatte, das auf dem Hügel stand. … Als sie aber zur Tenne Nachons kamen, griff Ussa nach der Lade Gottes und fasste sie an; denn die Rinder waren durchgegangen. Da entbrannte der Zorn des Herrn gegen Ussa. Gott schlug ihn dort wegen der Unehrerbietigkeit. Er starb daselbst bei der Lade Gottes. David wurde tief erschüttert darüber, dass der Herr Ussa so weggerissen hat. … Damals geriet David in Furcht vor dem Herrn und dachte: ‚Wie soll da die Lade des Herrn zu mir kommen?'</p>
				<cite><ScriptureRef reference="2 Sam 6, 3-9" /></cite>
			</blockquote>
		</div>

		<div class="zeuge" id="isaias">
			<h4 class="zeuge-head"><span class="zeuge-icon"><Sparkles size={16} /></span>Isaias</h4>
			<blockquote class="quote-scripture">
				<p>Im Todesjahr des Königs Ussia sah ich den Herrn. Er sass auf einem hohen und erhabenen Throne, seines Gewandes Schleppen füllten den Tempel. Über ihm schwebten Seraphim; sechs Flügel hatte ein jeder; mit zweien verhüllte er sein Angesicht, mit zweien bedeckte er seine Füsse, und mit zweien flog er. Einer rief dem andern zu und sprach: ‚Heilig, heilig, heilig ist der Herr der Heerscharen, die ganze Erde ist voll seiner Herrlichkeit.' Vor der Stimme des Rufenden erbebten die Pfosten der Türschwellen, und der Tempelraum füllte sich mit Rauch. Da sprach ich: ‚Wehe mir … denn den König, den Herrn der Heerscharen, haben meine Augen gesehen.'</p>
				<cite><ScriptureRef reference="Is 6, 1-5" /></cite>
			</blockquote>
			<p class="aside-note">Der Kanon der hl. Messe wird nicht umsonst mit dem <em>Sanctus</em> eingeleitet.</p>
			<p>Durch den Propheten verkündet Gott dem treulosen Volk seine Herrlichkeit:</p>
			<!-- In the source this passage is folded away; nothing on these pages auto-hides. -->
			<div class="bible-example">
				<span class="part-tag">Der Tag des Herrn &mdash; Is 2, 8&ndash;22</span>
				<blockquote class="quote-scripture">
					<p>Sein Land ist von Götzen voll. Ihrer Hände Machwerk beten sie an, das, was ihre Finger verfertigt. Doch geduckt wird der Mensch und erniedrigt der Mann, und du sollst sie nicht aufrichten! — Flieh in den Fels, verbirg dich im Staub vor dem Schrecken des Herrn, vor seiner glorreichen Pracht! Die stolzen Augen der Menschen werden gesenkt, es duckt sich der Hochmut der Männer, und erhaben ist allein der Herr an jenem Tag. Denn für den Herrn der Heerscharen kommt ein Tag über alles Stolze und Erhabene, über alles, was hoch ist — und doch so niedrig, über alle Zedern des Libanon, die emporragenden, hohen, und über alle Eichen von Basan, über alle hohen Berge und über alle emporragenden Hügel, über jeden hohen Turm und über jede trutzige Mauer, über alle Tarsisschiffe und über alle kostbaren Boote. Dann duckt sich der Stolz der Menschen und beugt sich der Hochmut der Männer, und erhaben allein ist der Herr an jenem Tag. Doch die Götzen verschwinden ganz und gar. In Felshöhlen und Erdlöchern verkriecht man sich vor dem Schrecken des Herrn, vor seiner glorreichen Pracht, wenn er sich erhebt, die Erde zu schrecken. An jenem Tag wirft der Mensch seine Götzen von Silber und Gold, die er sich gemacht zur Verehrung, hin zu den Ratten und Fledermäusen, um sich in Felsspalten und Steinklüfte zu verkriechen vor dem Schrecken des Herrn und seiner glorreichen Pracht, wenn er sich erhebt, die Erde zu schrecken. Sagt euch doch von dem Menschen los, der nur durch einen Hauch in seiner Nase besteht! Denn was sonst ist er wert?</p>
					<cite><ScriptureRef reference="Is 2, 8-22" /></cite>
				</blockquote>
			</div>
		</div>

		<div class="zeuge" id="petrus">
			<h4 class="zeuge-head"><span class="zeuge-icon"><Fish size={16} /></span>Petrus</h4>
			<blockquote class="quote-scripture">
				<p>Als Simon Petrus das sah, fiel er Jesus zu Füssen und sagte: ‚Geh weg von mir, Herr; denn ein sündiger Mensch bin ich.' Schrecken nämlich hatte ihn ergriffen sowie alle bei ihm über den Fischfang, den sie gemacht hatten.</p>
				<cite><ScriptureRef reference="Lk 5, 8f." /></cite>
			</blockquote>
		</div>
	</section>

	<!-- ============ V — DRITTE STUFE ============ -->
	<section class="topic c-gold" id="stufe-3">
		<div class="topic-head">
			<span class="topic-badge">3</span>
			<div>
				<p class="topic-eyebrow">Dritte Stufe &middot; aus dem Gedanken an die göttliche</p>
				<h2>Liebe</h2>
			</div>
		</div>
		<p>Auf der <strong>dritten Stufe</strong> reift die Gottesfurcht zu heiliger Ehrfurcht. Auch innerhalb der Liebe gibt es noch einmal ein Wachstum:</p>

		<ol class="growth">
			{#each liebesFurcht as f (f.grad)}
				<li class="growth-step" style:--g={f.grad}>
					<span class="growth-heart"><Heart size={14 + f.grad * 7} strokeWidth={1.8} /></span>
					<span class="growth-name">{f.name}</span>
					<span class="growth-liebe">{f.liebe}</span>
					<span class="growth-bar" aria-hidden="true"></span>
				</li>
			{/each}
		</ol>
		<blockquote class="quote-saint">
			<p>Die <u>Furcht der Anfänger</u> geht aus der wahren Liebe hervor, doch aus einer noch zarten, schwachen, erst beginnenden Liebe. Die <u>kindliche Furcht</u> geht aus einer festen, widerstandsfähigen, bereits nach Vollkommenheit strebenden Liebe hervor. Die <u>bräutliche Furcht</u> jedoch ist die Furcht einer bereits erlangten Höhe und Vollendung der Liebe.</p>
			<cite>Franz von Sales, Theotimus XI, 16, 3 f.</cite>
		</blockquote>

		<p>Wenn es bei Johannes heisst: <em>„Furcht ist nicht in der Liebe, sondern die vollkommene Liebe treibt die Furcht hinaus"</em>, ist damit zunächst die knechtische Furcht gemeint, denn er fährt fort: <em>„Die Furcht ist ja auf Bestrafung gerichtet; der aber in Furcht lebt, ist nicht vollkommen in der Liebe."</em> (<ScriptureRef reference="1 Joh 4, 18" />)</p>
		<p class="callout-key">Aber eine letzte Furcht bleibt auch in der vertrautesten Liebe. Der Geist heiliger Ehrfurcht ist überall, wo echte Liebe ist, sogar im Himmel (vgl. Thomas von Aquin, S. th. II-II, 19, 11).</p>
		<blockquote class="quote-scripture">
			<p>Sein Erbarmen gilt von Geschlecht zu Geschlecht denen, die ihn fürchten.</p>
			<cite><ScriptureRef reference="Lk 1, 50" /></cite>
		</blockquote>
		<blockquote class="quote-latin bilingual">
			<div class="bi-row">
				<p lang="la">Sancti nominis tui, Domine, timorem pariter et amorem fac nos habere perpetuum:</p>
				<p class="bi-de">Herr, lass uns immerdar Deinen hl. Namen zugleich fürchten und lieben;</p>
			</div>
			<div class="bi-row">
				<p lang="la">quia numquam tua gubernatione destituis, quos in soliditate tuæ dilectionis instituis.</p>
				<p class="bi-de">Du entziehst ja nie Deine Leitung jenen, die Du fest in Deiner Liebe begründest.</p>
			</div>
			<cite>Oration vom 2. Sonntag nach Pfingsten</cite>
		</blockquote>

		<h3>Enge und Weite</h3>
		<div class="contrast">
			<div class="contrast-side eng">
				<span class="contrast-icon"><Minimize2 size={20} strokeWidth={1.9} /></span>
				<span class="contrast-la">timor servilis</span>
				<span class="contrast-title">knechtische Furcht</span>
				<ul>
					<li>das Zittern des Sklaven vor der Rute seines Herrn</li>
					<li>auf Bestrafung gerichtet</li>
					<li>beengende Angst</li>
				</ul>
			</div>
			<div class="contrast-side weit">
				<span class="contrast-icon"><Maximize2 size={20} strokeWidth={1.9} /></span>
				<span class="contrast-la">timor filialis</span>
				<span class="contrast-title">kindliche Furcht</span>
				<ul>
					<li>fürchtet, die vertrauten Bande mit dem Geliebten zu verletzen</li>
					<li>bleibt auch in der vertrautesten Liebe</li>
					<li>macht das Herz weit</li>
				</ul>
			</div>
		</div>
		<div class="etymologie">
			<span class="latin">angustia</span>
			<span class="equals">=</span>
			<span class="meaning">Enge, Beklemmung</span>
		</div>
		<p>Die reife Gottesfurcht hat nichts mit beengender Angst (<em>angustia</em> = Enge, Beklemmung) zu tun. Es ist nicht mehr das Zittern des Sklaven vor der Rute seines Herrn. Die kindliche Furcht fürchtet, die vertrauten Bande mit dem Geliebten zu verletzen. Sie macht das Herz weit:</p>
		<blockquote class="quote-scripture">
			<p>Der Herr ward mir zur Stütze. Er führte mich hinaus ins Weite …</p>
			<cite><ScriptureRef reference="Ps 18, 19f." /></cite>
		</blockquote>
	</section>

	<!-- ============ VI — UNERSCHROCKENHEIT ============ -->
	<section class="topic c-blue" id="unerschrocken">
		<div class="topic-head">
			<span class="topic-badge"><Shield size={24} strokeWidth={1.9} /></span>
			<h2>Unerschrockenheit</h2>
		</div>
		<p>Wahre Gottesfurcht bewirkt <strong>Unerschrockenheit</strong>. Nach einem Wort von Robert Mäder gibt es nur zwei Möglichkeiten:</p>
		<div class="maeder">
			<div class="maeder-row bad">
				<span class="maeder-if">Gott nicht fürchten</span>
				<span class="maeder-arrow"><ArrowRight size={18} /></span>
				<span class="maeder-then">alles fürchten</span>
			</div>
			<div class="maeder-row good">
				<span class="maeder-if">Gott fürchten</span>
				<span class="maeder-arrow"><ArrowRight size={18} /></span>
				<span class="maeder-then">sonst nichts</span>
			</div>
			<p class="maeder-cite">
				Man fürchtet entweder Gott nicht — und dann alles; oder man fürchtet Gott — und sonst nichts.
				<span>Robert Mäder</span>
			</p>
		</div>
		<blockquote class="quote-scripture">
			<p>Fürchtet euch nicht vor denen, die den Leib töten, die Seele aber nicht zu töten vermögen; fürchtet vielmehr den, der Seele und Leib ins Verderben der Hölle zu stürzen vermag.</p>
			<cite><ScriptureRef reference="Mt 10, 28" /></cite>
		</blockquote>
		<p>Gottesfurcht bedeutet, in der Eindrücklichkeit Gottes zu leben und sich stets bewusst zu sein, wer er ist. Gott wird vor dem inneren Auge der Seele so gross, dass alles andere gering erscheint:</p>
		<div class="magnificat">
			<blockquote class="quote-latin">
				<p>Magnificat anima mea Dominum! &mdash; Hoch preiset meine Seele den Herrn.</p>
				<cite><ScriptureRef reference="Lk 1, 46" /></cite>
			</blockquote>
			<div class="etymologie">
				<span class="latin">Magnificat</span>
				<span class="equals">←</span>
				<span class="latin">magnum facere</span>
				<span class="equals">=</span>
				<span class="meaning">gross machen</span>
			</div>
			<p class="magnificat-note">Mit diesen Worten beginnt Maria ihren Lobgesang, als sie ihre Verwandte Elisabeth besucht (<ScriptureRef reference="Lk 1, 39-56" />). Die Seele kann Gott nicht grösser machen, als er ist; aber sie lässt ihn in sich gross werden. Je grösser Gott vor ihrem inneren Auge steht, desto kleiner wird sie sich selbst. Weil Maria demütig ist, kann Gott sie so sehr begnaden: „Respexit humilitatem! – Auf die Demut seiner Magd hat er geschaut!“ (<ScriptureRef reference="Lk 1, 48" />)</p>
		</div>

		<h3 class="echo bad">Gott nicht fürchten — <span>und dann alles</span></h3>
		<p>Vom Sünder sagt der Psalmist:</p>
		<blockquote class="quote-latin bilingual">
			<div class="bi-row">
				<p lang="la">Non est timor Dei ante oculos eorum …</p>
				<p class="bi-de">Die Gottesfurcht ist nicht vor ihren Augen …</p>
			</div>
			<div class="bi-row">
				<p lang="la">Illic trepidaverunt timore, ubi non erat timor.</p>
				<p class="bi-de">Dort zitterten sie vor Furcht, wo nichts zu fürchten war.</p>
			</div>
			<cite><ScriptureRef reference="Ps 13, 3.5" /> Vulgata</cite>
		</blockquote>
		<p>Vom treulosen Volk sagt Isaias:</p>
		<blockquote class="quote-scripture">
			<p>Was es fürchtet, sollt ihr nicht fürchten und sollt davor nicht erschrecken! Den Herrn der Heerscharen, ihn sollt ihr heilighalten! Er soll eure Furcht und euer Schrecken sein!</p>
			<cite><ScriptureRef reference="Is 8, 12f." /></cite>
		</blockquote>
		<p>Viele Kinder dieser Welt sind gefangen in weltlichen Sorgen um Gesundheit, materiellen Wohlstand und um die Gunst der Menschen. Sie werden gepeinigt von inneren Ängsten und psychischer Not. Sie fürchten sich vor Krankheit und Unglück, vor Misserfolg oder Schicksalsschlägen, vor Mobbing …</p>
		<div class="sorgen" aria-hidden="true">
			<div class="sorgen-group">
				<span class="sorgen-label">Sorgen um</span>
				<span class="sorgen-chips">
					{#each sorgenUm as s (s)}<span class="chip">{s}</span>{/each}
				</span>
			</div>
			<div class="sorgen-group">
				<span class="sorgen-label">Angst vor</span>
				<span class="sorgen-chips">
					{#each angstVor as s (s)}<span class="chip">{s}</span>{/each}
				</span>
			</div>
		</div>
		<h3 class="echo good">Gott fürchten — <span>und sonst nichts</span></h3>
		<p class="callout-key">Dem Gerechten kann lebendige Gottesfurcht zu wahrer Unerschrockenheit verhelfen.</p>
		<blockquote class="quote-scripture">
			<p>Da antwortete Moses dem Volke: ‚Fürchtet euch nicht! Denn um euch zu prüfen, ist Gott gekommen; damit die Furcht vor ihm bei euch herrsche, auf dass ihr nicht sündigt!' Das Volk blieb von ferne stehen, Moses aber näherte sich der dunklen Wolke, in der Gott war.</p>
			<cite><ScriptureRef reference="Ex 20, 20f." /></cite>
		</blockquote>

		<div class="zuflucht">
			{#each zuflucht as z (z.bild)}
				<div class="zuflucht-card">
					<span class="zuflucht-icon"><z.Icon size={20} strokeWidth={1.8} /></span>
					<span class="zuflucht-bild">{z.bild}</span>
					<span class="zuflucht-wort">{z.wort}</span>
					<span class="zuflucht-ref">{z.ref}</span>
				</div>
			{/each}
		</div>
		<p>Der Gerechte kann sagen:</p>
		<blockquote class="quote-scripture">
			<p>Der Herr ist für mich; so fürchte ich nichts. Was können mir Menschen noch antun? Der Herr ist für mich als mein Helfer; ich kann herabschauen auf meine Gegner. Besser ist es, auf den Herrn zu bauen, als auf Menschen zu vertrauen. Besser ist es, auf den Herrn zu bauen, als auf Fürsten zu vertrauen … Meine Kraft und meine Stärke ist der Herr, und er war meine Rettung.</p>
			<!-- The parser takes a range or a list, not both: the peek opens 6–9, the label keeps .14. -->
			<cite><ScriptureRef reference="Ps 118, 6-9" label="Ps 118, 6-9.14" /></cite>
		</blockquote>
		<blockquote class="quote-scripture">
			<p>Jetzt aber redet der Herr, der dich, Jakob, erschuf, der dich, Israel, formte: ‚Fürchte dich nicht, denn ich erlöse dich, rufe dich beim Namen, mein bist du! Schreitest du durch Wasser, ich bin bei dir, durch Ströme, sie schwemmen dich nicht fort; gehst du durch Feuer, du wirst nicht versengt, und die Flamme verbrennt dich nicht! Denn der Herr bin ich, dein Gott, der Heilige Israels, der dir hilft: ich gebe für dich Ägypten als Lösegeld hin, Kusch und Saba an deiner Statt; darum, weil du mir so wertvoll bist, hochgeehrt und von mir geliebt, gebe ich Menschen preis für dich und Völker für dein Leben. Fürchte dich nicht, denn ich bin bei dir!'</p>
			<cite><ScriptureRef reference="Is 43, 1-5" /></cite>
		</blockquote>
		<blockquote class="quote-scripture">
			<p>Der Herr ist mein Licht und mein Heil, vor wem sollte ich bangen (<em>quem timebo</em>)? Der Herr ist meines Lebens sicherer Schutz, vor wem sollte ich erschrecken? Dringen Übeltäter auf mich ein, mich zu verschlingen, meine Gegner und meine Feinde, sie müssen straucheln und fallen. Mag ein Heer sich wider mich lagern, mein Herz kennt keine Furcht. Erhebt sich Krieg wider mich, ich bleibe doch voll Zuversicht.</p>
			<cite><ScriptureRef reference="Ps 27, 1-3" /></cite>
		</blockquote>
		<blockquote class="quote-scripture">
			<p>Der du wohnst im Schutz des Höchsten, weilst im Schatten des Allmächtigen, sprich zum Herrn: ‚Meine Zuflucht und meine Burg, mein Gott, auf den ich vertraue!' Denn er ist es, der dich rettet aus dem Netz des Jägers, aus gefährlicher Lage. Mit seinen Fittichen schirmt er dich, unter seinen Flügeln findest du Zuflucht, Schild und Schutz ist seine Treue. Du brauchst nicht zu bangen vor dem Schrecken der Nacht, vor dem Pfeil, der am Tage schwirrt, vor der Pest, die im Dunkel schleicht, vor der Seuche, die wütet am Mittag. Ob tausend fallen an deiner Seite, zehntausend zu deiner Rechten, dich wird es nicht treffen.</p>
			<cite><ScriptureRef reference="Ps 91, 1-7" /></cite>
		</blockquote>
		<blockquote class="quote-scripture">
			<p>Fürchte dich nicht, du kleine Herde! Denn es hat eurem Vater gefallen, euch das Reich zu geben. Verkauft, was ihr habt, und gebt Almosen! Macht euch Beutel, die nicht veralten, einen Schatz im Himmel, der nicht abnimmt, wo kein Dieb herankommt und den keine Motte zerstört. Denn wo euer Schatz ist, da wird auch euer Herz sein.</p>
			<cite><ScriptureRef reference="Lk 12, 32-34" /></cite>
		</blockquote>

		<div class="closing-wish">
			<div class="closing-trio" aria-hidden="true">
				<span><Brain size={20} strokeWidth={1.8} />Denken</span>
				<span><MessageSquareQuote size={20} strokeWidth={1.8} />Reden</span>
				<span><Hand size={20} strokeWidth={1.8} />Tun</span>
			</div>
			<p>Möge unser ganzes Denken, Reden und Tun von wahrer Gottesfurcht erfüllt und geformt sein!</p>
		</div>
	</section>
</KatecheseArticle>

<style>
	/* The third stage's gold: deep enough to read on white, Nord's yellow on dark. */
	.c-gold {
		--vc: light-dark(#9a7414, var(--yellow));
	}

	.topic-eyebrow {
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
		margin: 0 0 0.15em;
	}
	.zeuge,
	#zeugen {
		scroll-margin-top: 4rem;
	}

	/* ---- Sirach: vier Bilder der Weisheit ---- */
	.weisheit {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
		margin: 1rem 0 1.5rem;
	}
	.weisheit-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 0.1em;
		background: color-mix(in oklab, var(--vc) 6%, var(--color-surface));
		border: 1px solid color-mix(in oklab, var(--vc) 25%, var(--color-border));
		border-radius: var(--radius-md);
		padding: 1rem 0.6rem;
	}
	.weisheit-icon {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--vc);
		color: #fff;
		margin-bottom: 0.25rem;
	}
	.weisheit-pre {
		font-size: 0.6rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.weisheit-wort {
		font-style: italic;
		font-weight: 600;
		font-size: var(--text-lg);
		color: var(--vc);
	}
	.weisheit-bild {
		font-size: var(--text-sm);
		line-height: 1.35;
		color: var(--color-text-secondary);
	}

	/* ---- Weisheit ↔ Torheit ---- */
	.fork {
		display: grid;
		gap: 0.5rem;
		margin: 1.5rem 0 1rem;
	}
	.fork-side {
		--fc: var(--blue);
		display: grid;
		grid-template-columns: auto auto auto 1fr;
		align-items: center;
		gap: 0.6rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-left: 3px solid var(--fc);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		padding: 0.6rem 1rem;
	}
	.fork-side.bad {
		--fc: var(--red);
	}
	.fork-icon {
		width: 34px;
		height: 34px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--fc) 14%, var(--color-surface));
		color: var(--fc);
	}
	.fork-from {
		font-weight: 600;
	}
	.fork-arrow {
		display: flex;
		color: var(--color-text-tertiary);
	}
	.fork-to {
		font-style: italic;
		font-size: var(--text-lg);
		color: var(--fc);
	}

	/* ---- Die drei Stufen (Treppe) ---- */
	.stairs {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		align-items: end;
		gap: 0.5rem;
		margin: 2rem 0 0;
		padding: 0;
	}
	.stair {
		margin: 0;
	}
	.stair-link {
		display: flex;
		flex-direction: column;
		gap: 0.15em;
		/* Each step is taller than the last — the stair rises with love. */
		min-height: calc(11rem + (var(--n) - 1) * 3.5rem);
		padding: 1rem;
		background: color-mix(in oklab, var(--vc) calc(4% + var(--n) * 3%), var(--color-surface));
		border: 1px solid color-mix(in oklab, var(--vc) 35%, var(--color-border));
		border-top: 4px solid var(--vc);
		border-radius: var(--radius-md);
		color: var(--color-text-primary);
		text-decoration: none;
		transition: scale var(--transition-fast), box-shadow var(--transition-fast);
	}
	.stair-link:hover,
	.stair-link:focus-visible {
		scale: 1.02;
		box-shadow: var(--shadow-sm);
	}
	.stair-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 0.5rem;
	}
	.stair-icon {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--vc);
		color: #fff;
	}
	.stair-ordinal {
		font-size: 0.6rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.stair-pre {
		font-style: italic;
		font-size: var(--text-sm);
		color: var(--color-text-tertiary);
	}
	.stair-gedanke {
		font-weight: 700;
		font-size: 1.35rem;
		line-height: 1.1;
		color: var(--vc);
	}
	.stair-furcht {
		font-size: 0.65rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-text-secondary);
		margin-top: 0.5rem;
	}
	.stair-kurz {
		font-size: var(--text-sm);
		line-height: 1.35;
		color: var(--color-text-secondary);
		margin-top: auto;
		padding-top: 0.5rem;
	}
	.stairs-axis {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.4em;
		margin: 0.5rem 0 0;
		padding-top: 0.25rem;
		border-top: 2px solid var(--color-border);
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}

	/* ---- Drei Funktionen ---- */
	.triad {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin: 1rem 0 1.5rem;
	}
	.triad-node {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.6rem;
		background: color-mix(in oklab, var(--vc) 6%, var(--color-surface));
		border: 1px solid color-mix(in oklab, var(--vc) 30%, var(--color-border));
		border-radius: var(--radius-md);
		padding: 0.6rem;
	}
	.triad-icon {
		width: 34px;
		height: 34px;
		flex-shrink: 0;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--vc);
		color: #fff;
	}
	.triad-name {
		font-style: italic;
		font-weight: 600;
		font-size: var(--text-lg);
		color: var(--vc);
	}

	/* ---- mysterium tremendum et fascinosum ---- */
	.mysterium {
		margin: 1.5rem 0;
		padding: 1rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		background: var(--color-bg-secondary);
		text-align: center;
	}
	.mysterium-head {
		display: block;
		font-style: italic;
		font-size: 1.6rem;
		margin-bottom: 0.6rem;
	}
	.mysterium-pair {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.6rem;
	}
	.mysterium-side {
		--mc: var(--red);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.1em;
		padding: 1rem 0.6rem;
		background: var(--color-surface);
		border: 1px solid color-mix(in oklab, var(--mc) 35%, var(--color-border));
		border-radius: var(--radius-md);
	}
	.mysterium-side.fascinosum {
		--mc: light-dark(#9a7414, var(--yellow));
	}
	.mysterium-icon {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--mc) 14%, var(--color-surface));
		color: var(--mc);
		margin-bottom: 0.25rem;
	}
	.mysterium-la {
		font-style: italic;
		font-weight: 600;
		font-size: var(--text-lg);
		color: var(--mc);
	}
	.mysterium-de {
		font-size: 0.6rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.mysterium-et {
		font-style: italic;
		font-size: var(--text-lg);
		color: var(--color-text-tertiary);
	}
	.mysterium figcaption {
		margin-top: 1rem;
		line-height: 1.5;
		color: var(--color-text-secondary);
	}

	/* ---- Zeugen ---- */
	.zeugen {
		list-style: none;
		margin: 1rem 0 2rem 17px;
		padding: 0;
		display: flex;
		flex-direction: column;
		border-left: 2px solid var(--color-border);
	}
	.zeugen li {
		margin: 0;
	}
	.zeugen-link {
		display: grid;
		grid-template-columns: auto 6.5rem 1fr auto;
		align-items: center;
		gap: 0.6rem;
		padding: 0.5rem 1rem;
		color: var(--color-text-primary);
		text-decoration: none;
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		transition: background var(--transition-fast);
	}
	.zeugen-link:hover,
	.zeugen-link:focus-visible {
		background: var(--color-bg-elevated);
	}
	.zeugen-icon {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--vc);
		color: #fff;
		margin-left: calc(-1rem - 17px);
		box-shadow: 0 0 0 3px var(--color-bg-primary);
	}
	.zeugen-name {
		font-weight: 600;
	}
	.zeugen-wort {
		font-style: italic;
		line-height: 1.35;
		color: var(--color-text-secondary);
	}
	.zeugen-ref {
		font-size: 0.65rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
		white-space: nowrap;
	}
	.zeuge {
		margin-top: 2rem;
	}
	.zeuge-head {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 0.6rem;
		padding-bottom: 0.25rem;
		border-bottom: 1px solid var(--color-border);
		font-size: 1rem;
	}
	.zeuge-icon {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--vc) 14%, var(--color-surface));
		color: var(--vc);
	}
	.bible-example {
		margin: 1rem 0;
	}

	/* ---- Wachstum innerhalb der Liebe ---- */
	.growth {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin: 1rem 0 1.5rem;
		padding: 0;
	}
	.growth-step {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 0.2em;
		margin: 0;
		padding: 1rem 0.6rem;
		background: color-mix(in oklab, var(--red) calc(var(--g) * 3%), var(--color-surface));
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
	}
	.growth-heart {
		height: 40px;
		display: grid;
		place-items: center;
		color: var(--red);
	}
	.growth-heart :global(svg) {
		fill: color-mix(in oklab, var(--red) calc(var(--g) * 33%), transparent);
	}
	.growth-name {
		font-style: italic;
		font-weight: 600;
		font-size: var(--text-lg);
	}
	.growth-liebe {
		font-size: var(--text-sm);
		line-height: 1.35;
		color: var(--color-text-secondary);
	}
	.growth-bar {
		align-self: stretch;
		height: 3px;
		margin-top: auto;
		background: linear-gradient(to right, var(--red) calc(var(--g) / 3 * 100%), var(--color-border) 0);
	}

	/* ---- Latin and German, line by line ---- */
	.bilingual .bi-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		column-gap: 1.25rem;
		padding: 0.1em 0;
	}
	.bilingual .bi-de {
		font-variant: normal;
		color: var(--color-text-secondary);
	}

	/* ---- Enge und Weite ---- */
	.contrast {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
		margin: 1rem 0;
	}
	.contrast-side {
		--cc: var(--red);
		display: flex;
		flex-direction: column;
		gap: 0.15em;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-top: 3px solid var(--cc);
		border-radius: var(--radius-md);
		padding: 1rem;
	}
	.contrast-side.weit {
		--cc: var(--blue);
	}
	.contrast-icon {
		width: 38px;
		height: 38px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--cc) 14%, var(--color-surface));
		color: var(--cc);
		margin-bottom: 0.5rem;
	}
	.contrast-la {
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.contrast-title {
		font-weight: 700;
		font-size: var(--text-lg);
		color: var(--cc);
	}
	.contrast-side ul {
		margin: 0.5rem 0 0;
		padding-left: 1.1em;
	}
	.contrast-side li {
		font-size: 0.92rem;
		line-height: 1.4;
		color: var(--color-text-secondary);
		margin: 0.2em 0;
	}

	/* ---- Robert Mäder ---- */
	.maeder {
		display: grid;
		gap: 0.5rem;
		margin: 1rem 0 1.5rem;
	}
	.maeder-row {
		--rc: var(--red);
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.6rem;
		padding: 0.6rem 1rem;
		border: 1px solid color-mix(in oklab, var(--rc) 30%, var(--color-border));
		border-radius: var(--radius-md);
		background: color-mix(in oklab, var(--rc) 5%, var(--color-surface));
	}
	.maeder-row.good {
		--rc: var(--blue);
	}
	.maeder-if {
		font-weight: 600;
		text-align: right;
	}
	.maeder-arrow {
		display: flex;
		color: var(--rc);
	}
	.maeder-then {
		font-style: italic;
		font-weight: 600;
		font-size: 1.3rem;
		color: var(--rc);
	}
	.maeder-cite {
		margin: 0.25rem 0 0;
		font-style: italic;
		text-align: center;
		color: var(--color-text-secondary);
	}
	.maeder-cite span {
		display: block;
		font-style: normal;
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
		margin-top: 0.3em;
	}

	/* ---- Mäder-Echo als Zwischenüberschriften ---- */
	.echo {
		--rc: var(--red);
		padding-left: 0.6rem;
		border-left: 3px solid var(--rc);
	}
	.echo.good {
		--rc: var(--blue);
	}
	.echo span {
		font-style: italic;
		color: var(--rc);
	}

	/* ---- Magnificat ---- */
	.magnificat {
		margin: 1.5rem 0;
		padding: 1rem 1.25rem;
		border: 1px solid var(--color-border);
		border-top: 3px solid var(--vc);
		border-radius: var(--radius-md);
		background: var(--color-bg-secondary);
	}
	.magnificat blockquote {
		margin: 0;
	}
	.magnificat .etymologie {
		justify-content: flex-start;
		margin: 1rem 0;
		padding-top: 1rem;
		border-top: 1px solid var(--color-border);
	}
	.magnificat-note {
		margin: 0;
		color: var(--color-text-secondary);
	}

	/* ---- Weltliche Sorgen ---- */
	.sorgen {
		display: grid;
		gap: 0.5rem;
		margin: 1rem 0;
	}
	.sorgen-group {
		display: grid;
		grid-template-columns: 6.5rem 1fr;
		align-items: baseline;
		gap: 0.6rem;
	}
	.sorgen-label {
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
		text-align: right;
	}
	.sorgen-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.chip {
		font-size: var(--text-sm);
		padding: 0.15em 0.7em;
		border: 1px dashed var(--color-border);
		border-radius: var(--radius-pill);
		color: var(--color-text-secondary);
		background: var(--color-surface);
	}

	/* ---- Bilder der Zuflucht ---- */
	.zuflucht {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin: 1rem 0 1.5rem;
	}
	.zuflucht-card {
		display: grid;
		grid-template-columns: auto 1fr;
		grid-template-areas: 'icon bild' 'icon wort' 'icon ref';
		column-gap: 0.6rem;
		align-items: start;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-left: 3px solid var(--vc);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		padding: 0.6rem;
	}
	.zuflucht-icon {
		grid-area: icon;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--vc) 14%, var(--color-surface));
		color: var(--vc);
	}
	.zuflucht-bild {
		grid-area: bild;
		font-weight: 700;
		line-height: 1.15;
		color: var(--vc);
	}
	.zuflucht-wort {
		grid-area: wort;
		font-style: italic;
		font-size: var(--text-sm);
		line-height: 1.35;
		color: var(--color-text-secondary);
	}
	.zuflucht-ref {
		grid-area: ref;
		font-size: 0.6rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
		margin-top: 0.2em;
	}

	/* ---- Schlusswunsch ---- */
	.closing-wish {
		margin: 2.5rem 0 0;
		padding: 1.5rem 1rem;
		text-align: center;
		border-top: 1px solid var(--color-border);
		border-bottom: 1px solid var(--color-border);
	}
	.closing-trio {
		display: flex;
		justify-content: center;
		gap: 2rem;
		margin-bottom: 1rem;
	}
	.closing-trio span {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3em;
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--vc);
	}
	.closing-wish p {
		margin: 0 auto;
		font-style: italic;
		font-size: 1.3rem;
		line-height: 1.35;
	}

	/* ---- Mobile ---- */
	@media (max-width: 760px) {
		.weisheit,
		.zuflucht {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (max-width: 600px) {
		/* The stair turns into a staircase descending to the right. */
		.stairs {
			grid-template-columns: 1fr;
		}
		.stair {
			margin-left: calc((var(--n) - 1) * 1.5rem);
		}
		.stair-link {
			min-height: 0;
		}
		.stairs-axis {
			display: none;
		}
		.triad,
		.growth,
		.contrast,
		.zuflucht {
			grid-template-columns: 1fr;
		}
		.bilingual .bi-row {
			grid-template-columns: 1fr;
		}
		.bilingual .bi-de {
			margin-bottom: 0.4em;
		}
		.fork-side {
			grid-template-columns: auto 1fr;
		}
		.fork-arrow {
			display: none;
		}
		.fork-to {
			grid-column: 2;
		}
		.mysterium-pair {
			grid-template-columns: 1fr;
		}
		.zeugen-link {
			grid-template-columns: auto 1fr auto;
			grid-template-areas: 'icon name ref' 'icon wort wort';
			row-gap: 0;
		}
		.zeugen-icon {
			grid-area: icon;
		}
		.zeugen-name {
			grid-area: name;
		}
		.zeugen-ref {
			grid-area: ref;
		}
		.zeugen-wort {
			grid-area: wort;
		}
		.maeder-row {
			grid-template-columns: auto auto 1fr;
		}
		.maeder-if {
			text-align: left;
		}
	}
</style>
