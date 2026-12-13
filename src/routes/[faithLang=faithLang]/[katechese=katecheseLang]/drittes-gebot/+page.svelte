<script>
	import KatecheseArticle from '#lib/components/faith/KatecheseArticle.svelte';
	import ScriptureRef from '#lib/components/faith/bible/ScriptureRef.svelte';
	import CccRef from '#lib/components/faith/ccc/CccRef.svelte';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Handshake from '@lucide/svelte/icons/handshake';
	import DoorOpen from '@lucide/svelte/icons/door-open';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import Sunrise from '@lucide/svelte/icons/sunrise';
	import Flame from '@lucide/svelte/icons/flame';
	import Church from '@lucide/svelte/icons/church';
	import Sun from '@lucide/svelte/icons/sun';
	import Cross from '@lucide/svelte/icons/cross';
	import Anchor from '@lucide/svelte/icons/anchor';
	import { DRITTES_GEBOT } from '#lib/components/faith/KatecheseSeries.svelte';

	const tocItems = [
		{ id: 'sabbat', short: 'Der Sabbat im Alten Bund', href: '#sabbat' },
		{ id: 'jesus', short: 'Jesus und der Sabbat', href: '#jesus' },
		{ id: 'sonntag', short: 'Der christliche Sonntag', href: '#sonntag' },
		{ id: 'ursprung', short: 'Ursprung', href: '#ursprung', group: 'Der Sonntag' },
		{ id: 'zeugnis', short: 'Zeugnis der ersten Christen', href: '#zeugnis', group: 'Der Sonntag' },
		{ id: 'sinn', short: 'Der Sinn des Sonntags', href: '#sinn', group: 'Der Sonntag' }
	];

	// Die Woche: der Sabbat ist ihr letzter, der Sonntag ihr erster Tag.
	const woche = [1, 2, 3, 4, 5, 6, 7];

	// Drei Motive der Sabbatheiligung im Alten Bund.
	const motive = [
		{ id: 'schoepfung', icon: Sparkles, name: 'Gedächtnis der Schöpfung', note: 'Gott ruhte am siebten Tag und heiligte ihn.' },
		{ id: 'bund', icon: Handshake, name: 'Zeichen des Bundes', note: 'ein immerwährendes Zeichen zwischen Gott und Israel' },
		{ id: 'befreiung', icon: DoorOpen, name: 'Erinnerung an die Befreiung', note: 'aus der Knechtschaft Ägyptens' }
	];

	// Sechs Streitfälle um den Sabbat in den Evangelien.
	const streitfaelle = [
		{ id: 'aehren', n: 1, name: 'Die Jünger pflücken Ähren', ref: 'Mt 12; Mk 2; Lk 6' },
		{ id: 'lahme-hand', n: 2, name: 'Ein Mann mit einer lahmen Hand', ref: 'Mt 12; Mk 3; Lk 6' },
		{ id: 'gekruemmte-frau', n: 3, name: 'Eine gekrümmte Frau', ref: 'Lk 13' },
		{ id: 'wassersucht', n: 4, name: 'Ein Mann mit Wassersucht', ref: 'Lk 14' },
		{ id: 'betesda', n: 5, name: 'Der Gelähmte am Teich Betesda', ref: 'Joh 5' },
		{ id: 'blindgeborener', n: 6, name: 'Ein Blindgeborener', ref: 'Joh 9' }
	];

	// Jesu Schluss vom Geringeren auf das Grössere.
	const minori = [
		{ was: 'sein einziges Schaf aus der Grube ziehen', ref: 'Mt 12, 11' },
		{ was: 'Rind oder Esel zur Tränke führen', ref: 'Lk 13, 15' },
		{ was: 'Kind oder Rind aus dem Brunnen ziehen', ref: 'Lk 14, 5' }
	];

	// Gebetshaltung beim Angelus bzw. Regina cæli.
	const haltung = [
		{ wann: 'an Werktagen', gebet: 'Angelus', wie: 'kniend', stehend: false },
		{ wann: 'ab Samstagabend und sonntags', gebet: 'Angelus', wie: 'stehend', stehend: true },
		{ wann: 'in der österlichen Zeit', gebet: 'Regina cæli', wie: 'stehend', stehend: true }
	];

	// Vier Namen für den Sinn des Sonntags.
	const namen = [
		{ id: 'tag-des-herrn', icon: Church, name: 'Tag des Herrn und Tag der Kirche' },
		{ id: 'tag-des-lichtes', icon: Sun, name: 'Tag der Dreifaltigkeit und des Lichtes' },
		{ id: 'tag-der-erloesung', icon: Cross, name: 'Tag der Erlösung' },
		{ id: 'tag-der-hoffnung', icon: Anchor, name: 'Tag der Besinnung und der Hoffnung' }
	];

	// Der Ablauf des Gottesdienstes, wie ihn Justin schildert.
	const justin = [
		'Zusammenkunft aller an einem Ort',
		'Lesung aus den Aposteln und Propheten',
		'Ansprache des Vorstehers',
		'Gebet aller, stehend, für die ganze Welt',
		'Brot und ein Becher mit Wasser und Wein',
		'Lob und Preis zum Vater',
		'Amen des ganzen Volkes',
		'Austeilung durch die Diakone, auch an die Abwesenden'
	];
</script>

<KatecheseArticle
	slug="drittes-gebot"
	title="Vom Sabbat zum Sonntag"
	metaDescription="Das dritte Gebot Gottes — der Sabbat im Alten Bund, Jesus als Herr über den Sabbat und der christliche Sonntag als Tag des Herrn. Katechese nach P. Martin Ramm FSSP"
	headline="Vom Sabbat zum Sonntag"
	description="Katechese zum dritten Gebot Gottes — der Sabbat im Alten Bund, Jesus als Herr über den Sabbat und der christliche Sonntag als Tag des Herrn. Aufbereitung des Glaubenskurses (3. Hauptteil) von P. Martin Ramm FSSP."
	about="Drittes Gebot"
	crumbName="Vom Sabbat zum Sonntag"
	eyebrow="Drittes Gebot"
	heading="Vom Sabbat zum Sonntag"
	{tocItems}
	series={{ gebot: 'Das dritte Gebot', parts: DRITTES_GEBOT, current: 1 }}
>
<div class="sonntag-page">
	<div class="gebot-header">
		<span class="gebot-nr">III</span>
		<div>
			<h2>Gedenke, dass du den Sonntag heiligst</h2>
			<p class="gebot-text-full">Dem christlichen Sonntag ging im Alten Bund der Sabbat voraus.</p>
		</div>
	</div>

	<!-- Die Woche: vom siebten Tag zum ersten -->
	<figure class="woche">
		<div class="woche-bogen" aria-hidden="true">
			<span>vom Schatten zur Erfüllung</span>
		</div>
		<ol class="woche-tage">
			{#each woche as n (n)}
				{#if n === 1}
					<li class="wtag sonntag">
						<a class="wtag-link" href="#sonntag">
							<span class="wtag-nr">1</span>
							<span class="wtag-name">Sonntag</span>
							<span class="wtag-note">Auferstehung und Pfingsten</span>
						</a>
					</li>
				{:else if n === 7}
					<li class="wtag sabbat">
						<a class="wtag-link" href="#sabbat">
							<span class="wtag-nr">7</span>
							<span class="wtag-name">Sabbat</span>
							<span class="wtag-note">Gott ruhte von seinem Werk</span>
						</a>
					</li>
				{:else}
					<li class="wtag" aria-hidden="true">
						<span class="wtag-nr">{n}</span>
					</li>
				{/if}
			{/each}
		</ol>
		<figcaption>Der Sabbat war der letzte Tag der Woche, <em>„Schatten des Kommenden"</em> (<ScriptureRef reference="Kol 2, 17" />). Der Sonntag ist ihr erster Tag — und nicht der letzte Teil des Weekends.</figcaption>
	</figure>

	<!-- ============ I — DER SABBAT IM ALTEN BUND ============ -->
	<section class="topic c-gold" id="sabbat">
		<div class="topic-head">
			<span class="topic-badge">I</span>
			<h2>Der Sabbat im Alten Bund</h2>
		</div>
		<p>Bei der Heiligung des Sabbats klangen mehrere Motive zusammen:</p>

		<div class="motive">
			{#each motive as mo (mo.id)}
				<a class="motiv" href={`#${mo.id}`}>
					<span class="motiv-icon"><mo.icon size={22} strokeWidth={1.8} /></span>
					<span class="motiv-name">{mo.name}</span>
					<span class="motiv-note">{mo.note}</span>
				</a>
			{/each}
		</div>

		<div class="part" id="schoepfung">
			<span class="part-tag">A &middot; Gedächtnis der Schöpfung</span>
			<p>Bei der Schöpfung setzte Gott die Lichter am Firmament nicht nur zur Unterscheidung von Tag und Nacht ein. Sie sollten auch <em>„Zeichen sein für Festzeiten, für Tage und Jahre"</em> (<ScriptureRef reference="Gen 1, 14" />).</p>
			<p>Gott segnete den siebten Schöpfungstag und heiligte ihn:</p>
			<blockquote class="quote-scripture">
				<p>Gott vollendete am siebten Tag sein Werk, das er vollbracht hatte, und ruhte am siebten Tag von all seinem Werke, das er vollbracht hatte. Und Gott segnete den siebten Tag und heiligte ihn.</p>
				<cite><ScriptureRef reference="Gen 2, 2-3" /></cite>
			</blockquote>
			<p>Im Dekalog heisst es:</p>
			<blockquote class="quote-scripture">
				<p>Gedenke des Sabbattages, um ihn heilig zu halten. Sechs Tage lang sollst du arbeiten und all deine Geschäfte verrichten. Doch der siebte Tag ist ein Ruhetag für den Herrn, deinen Gott. Du sollst an ihm keinerlei Arbeit tun, weder du selbst noch dein Sohn, noch deine Tochter, noch dein Knecht, noch deine Magd, noch dein Vieh, noch dein Fremdling, der sich in deinen Toren befindet. Denn in sechs Tagen hat der Herr den Himmel, die Erde, das Meer und alles, was in ihnen ist, erschaffen; doch am siebten Tage ruhte er. Darum segnete der Herr den Sabbat und erklärte ihn für heilig.</p>
				<cite><ScriptureRef reference="Ex 20, 8-11" />; vgl. <ScriptureRef reference="Ex 31, 15" label="31, 15" /></cite>
			</blockquote>
		</div>

		<div class="part" id="bund">
			<span class="part-tag">B &middot; Zeichen des Bundes</span>
			<p>Der Sabbat war Zeichen der besonderen Beziehung zwischen Gott und Israel, denn so sprach Gott zu Moses:</p>
			<blockquote class="quote-scripture">
				<p>Sage den Israeliten: ‚Haltet meine Sabbate; denn sie sind ein Zeichen zwischen mir und euch in all euren Geschlechtern. Daran soll man erkennen, dass ich, der Herr, es bin, der euch heiligt. Haltet also den Sabbat; denn heilig soll er euch sein.'</p>
				<cite><ScriptureRef reference="Ex 31, 13-14" /></cite>
			</blockquote>
			<blockquote class="quote-scripture">
				<p>Zwischen mir und zwischen Israels Söhnen sei er ein immerwährendes Zeichen. Denn in sechs Tagen hat der Herr Himmel und Erde erschaffen, am siebten Tage aber ruhte er und atmete auf.</p>
				<cite><ScriptureRef reference="Ex 31, 17" /></cite>
			</blockquote>
		</div>

		<div class="part" id="befreiung">
			<span class="part-tag">C &middot; Erinnerung an die Befreiung aus der Knechtschaft Ägyptens</span>
			<p>Im Deuteronomium wird die Sabbatruhe ausserdem mit der Befreiung aus der Sklaverei begründet:</p>
			<blockquote class="quote-scripture">
				<p>Halte den Sabbat: Heilige ihn, wie der Herr, dein Gott, dir gebot! Sechs Tage sollst du arbeiten und alle deine Geschäfte verrichten. Der siebte Tag aber ist ein Ruhetag zu Ehren des Herrn, deines Gottes; du sollst keinerlei Geschäfte an ihm verrichten, weder du selbst, noch dein Sohn, noch deine Tochter, noch dein Knecht, noch deine Magd, noch dein Ochse, noch dein Esel, noch all dein Vieh, noch der Fremde, der in deinen Toren sich aufhält, damit auch dein Knecht und deine Magd ruhen wie du. Denke daran, dass auch du in Ägypten Sklave warst und dich der Herr, dein Gott, mit starker Hand und ausgestrecktem Arm hinweggeführt hat! Darum hat der Herr, dein Gott, dir geboten, den Sabbat zu heiligen.</p>
				<cite><ScriptureRef reference="Dt 5, 12-15" /></cite>
			</blockquote>
		</div>

		<h3 id="verheissung">Die Verheissung von Segen</h3>
		<p>Mit der Heiligung des Sabbats verbinden die Propheten die Verheissung von Segen:</p>
		<blockquote class="quote-scripture">
			<p>Wenn du vom Sabbat deinen Fuss fernhältst, deine Geschäfte nicht betreibst an meinem heiligen Tag, den Sabbat eine Wonne nennst und den heiligen Tag dem Herrn ehrwürdig; und wenn du ihn ehrst, indem du keine Gänge machst, deinen Geschäften nicht nachspürst und keine Verhandlungen pflegst, dann wirst du deine Wonne am Herrn haben. Ich lasse dich über die Höhen des Landes einherfahren und das Erbe deines Ahnherrn Jakob geniessen. Wohlan, der Mund des Herrn hat gesprochen!</p>
			<cite><ScriptureRef reference="Is 58, 13f." label="Is 58, 13 f." /></cite>
		</blockquote>
	</section>

	<!-- ============ II — JESUS UND DER SABBAT ============ -->
	<section class="topic c-red" id="jesus">
		<div class="topic-head">
			<span class="topic-badge">II</span>
			<h2>Jesus und der Sabbat</h2>
		</div>
		<p>In der Auseinandersetzung mit den Pharisäern über die Sabbatfrage offenbart sich der Anspruch Jesu, Herr über den Sabbat zu sein.</p>

		<figure class="kyrios">
			<span class="kyrios-gr" lang="grc">κύριος τοῦ σαββάτου</span>
			<figcaption>Herr über den Sabbat <span><ScriptureRef reference="Mt 12, 8" /></span></figcaption>
		</figure>

		<p>Die Evangelien berichten von sechs Streitfällen:</p>
		<ol class="faelle">
			{#each streitfaelle as f (f.id)}
				<li>
					<a class="faelle-link" href={`#${f.id}`}>
						<span class="faelle-n">{f.n}</span>
						<span class="faelle-name">{f.name}</span>
						<span class="faelle-ref">{f.ref}</span>
					</a>
				</li>
			{/each}
		</ol>

		<div class="fall" id="aehren">
			<h3 class="fall-head">
				<span class="fall-n">1</span>
				<span class="fall-title">Die Jünger pflücken Ähren</span>
				<span class="fall-ref"><ScriptureRef reference="Mt 12, 1-8" />; <ScriptureRef reference="Mk 2, 23-28" />; <ScriptureRef reference="Lk 6, 1-5" /></span>
			</h3>
			<p>Als Jesu Jünger am Sabbat Ähren rupfen und essen, werfen die Pharisäer ihnen vor, Unerlaubtes zu tun. Jesus verweist auf David, der mit seinen Begleitern die Schaubrote ass (<ScriptureRef reference="1 Sam 21, 1-7" />), und auf die Priester, die im Tempel am Sabbat Dienst tun.</p>
			<ul class="logia">
				<li><q>Ich sage euch: Hier ist mehr als der Tempel.</q><cite><ScriptureRef reference="Mt 12, 6" /></cite></li>
				<li><q>Barmherzigkeit will ich, nicht Opfer.</q><cite><ScriptureRef reference="Mt 12, 7" /></cite></li>
				<li><q>Denn der Menschensohn ist Herr über den Sabbat.</q><cite><ScriptureRef reference="Mt 12, 8" /></cite></li>
				<li><q>Der Sabbat ist um des Menschen willen da und nicht der Mensch um des Sabbats willen.</q><cite><ScriptureRef reference="Mk 2, 27" /></cite></li>
			</ul>
		</div>

		<div class="fall" id="lahme-hand">
			<h3 class="fall-head">
				<span class="fall-n">2</span>
				<span class="fall-title">Heilung eines Mannes mit einer lahmen Hand</span>
				<span class="fall-ref"><ScriptureRef reference="Mt 12, 9-14" />; <ScriptureRef reference="Mk 3, 1-6" />; <ScriptureRef reference="Lk 6, 6-11" /></span>
			</h3>
			<p>In der Synagoge beobachten Schriftgelehrte und Pharisäer Jesus, um ihn anzuklagen. Jesus fragt, ob man am Sabbat Gutes tun und Leben retten dürfe, und heilt den Mann.</p>
			<ul class="logia">
				<li><q>Ist einer unter euch, der sein einziges Schaf, wenn es am Sabbat in eine Grube fällt, nicht ergreifen und herausziehen würde?</q><cite><ScriptureRef reference="Mt 12, 11" /></cite></li>
				<li><q>Er blickte sie ringsherum zürnend an, betrübt über die Verhärtung ihres Herzens.</q><cite><ScriptureRef reference="Mk 3, 5" /></cite></li>
				<li class="reaktion"><q>Die Pharisäer aber gingen hin und fassten den Entschluss, ihn zu töten.</q><cite><ScriptureRef reference="Mt 12, 14" /></cite></li>
			</ul>
		</div>

		<div class="fall" id="gekruemmte-frau">
			<h3 class="fall-head">
				<span class="fall-n">3</span>
				<span class="fall-title">Heilung einer Frau am Sabbat</span>
				<span class="fall-ref"><ScriptureRef reference="Lk 13, 10-17" /></span>
			</h3>
			<p>Jesus heilt am Sabbat eine Frau, die seit achtzehn Jahren gekrümmt ist. Der Synagogenvorsteher kritisiert, an sechs Tagen dürfe man arbeiten. Man solle an einem anderen Tag zur Heilung kommen. Jesus hält ihm entgegen, dass man am Sabbat ein Rind oder einen Esel zur Tränke führt. Um wie viel mehr solle diese <em>„Tochter Abrahams"</em> von ihrer Fessel befreit werden.</p>
			<ul class="logia">
				<li><q>Als er dies sagte, wurden alle seine Widersacher beschämt, und das ganze Volk freute sich über alles Herrliche, was durch ihn geschah.</q><cite><ScriptureRef reference="Lk 13, 17" /></cite></li>
			</ul>
		</div>

		<div class="fall" id="wassersucht">
			<h3 class="fall-head">
				<span class="fall-n">4</span>
				<span class="fall-title">Heilung eines Mannes mit Wassersucht</span>
				<span class="fall-ref"><ScriptureRef reference="Lk 14, 1-6" /></span>
			</h3>
			<p>Bei einem Mahl im Haus eines führenden Pharisäers heilt Jesus am Sabbat einen Mann mit Wassersucht. Auf seine Frage, ob Heilen am Sabbat erlaubt sei, schweigen die Gesetzeslehrer und Pharisäer. Jesus fragt, wer nicht sofort ein Kind oder sein Rind aus einem Brunnen ziehen würde, wenn es hineinfiele — auch am Sabbat.</p>
			<ul class="logia">
				<li><q>Darauf konnten sie ihm nichts erwidern.</q><cite><ScriptureRef reference="Lk 14, 6" /></cite></li>
			</ul>
		</div>

		<!-- Dreimal derselbe Schluss: vom Geringeren auf das Grössere -->
		<figure class="minori">
			<span class="minori-head">Dreimal derselbe Schluss</span>
			<div class="minori-body">
				<ul class="minori-faelle">
					{#each minori as mi (mi.ref)}
						<li>
							<span class="minori-was">{mi.was}</span>
							<span class="minori-ref"><ScriptureRef reference={mi.ref} /></span>
						</li>
					{/each}
				</ul>
				<span class="minori-pfeil" aria-hidden="true"><ArrowRight size={20} strokeWidth={1.8} /></span>
				<p class="minori-schluss">Um wie viel mehr darf man am Sabbat einem <strong>Menschen</strong> helfen.</p>
			</div>
			<figcaption>Was am Sabbat für ein Tier erlaubt ist, kann einem Menschen nicht verwehrt sein.</figcaption>
		</figure>

		<div class="fall" id="betesda">
			<h3 class="fall-head">
				<span class="fall-n">5</span>
				<span class="fall-title">Der Gelähmte am Teich Betesda</span>
				<span class="fall-ref"><ScriptureRef reference="Joh 5, 1-18" /></span>
			</h3>
			<p>Jesus heilt einen Mann, der seit 38 Jahren krank ist, und sagt ihm, er solle seine Bahre nehmen und gehen, was einige beanstanden.</p>
			<ul class="logia">
				<li class="reaktion"><q>Jesus aber hielt ihnen entgegen: Mein Vater wirkt bis jetzt und auch ich wirke. Deshalb trachteten die Juden noch mehr danach, ihn zu töten, weil er nicht nur den Sabbat brach, sondern auch Gott seinen Vater nannte und sich damit Gott gleichstellte.</q><cite><ScriptureRef reference="Joh 5, 17-18" /></cite></li>
			</ul>
		</div>

		<div class="fall" id="blindgeborener">
			<h3 class="fall-head">
				<span class="fall-n">6</span>
				<span class="fall-title">Streit um die Heilung eines Blindgeborenen</span>
				<span class="fall-ref"><ScriptureRef reference="Joh 9, 13-34" /></span>
			</h3>
			<p>Jesus heilt am Sabbat einen von Geburt an blinden Mann. Einige meinen, Jesus könnte nicht von Gott sein, weil er den Sabbat nicht halte. Andere aber sagten:</p>
			<ul class="logia">
				<li><q>Wie kann ein sündiger Mensch solche Zeichen tun?</q><cite><ScriptureRef reference="Joh 9, 16" /></cite></li>
			</ul>
		</div>
	</section>

	<!-- ============ III — DER CHRISTLICHE SONNTAG ============ -->
	<section class="topic" id="sonntag">
		<div class="topic-head">
			<span class="topic-badge">III</span>
			<h2>Der christliche Sonntag</h2>
		</div>

		<!-- A — Ursprung -->
		<div class="part" id="ursprung">
			<span class="part-tag">A &middot; Ursprung</span>
			<p>Der Sonntag ist der erste Tag der Woche und der Tag der Auferstehung Christi. Die Kirche feiert ihn als <em>Tag des Herrn</em>.</p>
			<p>Er steht in enger Beziehung zum Sabbat, der als <em>„Schatten des Kommenden"</em> (<ScriptureRef reference="Kol 2, 17" />) für die Zeit vor der Ankunft des Erlösers gegeben war.</p>
			<p>In der Auseinandersetzung mit den Pharisäern bekräftigt Christus seine Autorität als <em>„Herr über den Sabbat"</em> (<ScriptureRef reference="Mt 12, 8" />). Er offenbart den wahren Sinn des Sabbats (<CccRef n={2173} />) und führt ihn aus dem vorbildhaften Schatten ins helle Licht der Erfüllung hinüber.</p>

			<p>Jeder Sonntag ist sowohl ein kleines Ostern als auch ein kleines Pfingstfest.</p>
			<div class="feste">
				<div class="fest">
					<span class="fest-icon"><Sunrise size={22} strokeWidth={1.8} /></span>
					<span class="fest-name">ein kleines Ostern</span>
					<span class="fest-desc">Am Ostersonntag ist Jesus auferstanden.</span>
				</div>
				<div class="fest">
					<span class="fest-icon"><Flame size={22} strokeWidth={1.8} /></span>
					<span class="fest-name">ein kleines Pfingstfest</span>
					<span class="fest-desc">Am Pfingstsonntag hat er den Heiligen Geist gesandt.</span>
				</div>
			</div>

			<h3 id="stehen">Stehen zum Gebet</h3>
			<p>Als Zeichen und zum Ausdruck der Auferstehungsfreude hat im Jahr 325 das Konzil von Nizäa in seinem 20. Kanon zur Vereinheitlichung der damals schon bestehenden Praxis angeordnet, sonntags und in der Zeit von Ostern bis Pfingsten beim Gebet zu stehen.</p>
			<p>Dazu erklärt der hl. Basilius um 374:</p>
			<blockquote class="quote-saint">
				<p>Wir verrichten unsere Gebete am ersten Tag der Woche im Stehen; warum, wissen jedoch nicht alle. Denn durch unsere Haltung beim Gebet erinnern wir uns am Auferstehungstag an die Gnade, die uns geschenkt ist: dass wir mit Christus auferstanden sind und nach dem streben sollen, was droben ist.</p>
				<cite>Über den Heiligen Geist 27, 66; PG 32, 188a–192d</cite>
			</blockquote>
			<p>Bis heute ist es vielerorts Brauch, den <em>Angelus</em> an Werktagen kniend, ab dem Samstagabend und sonntags aber stehend zu beten. Während der gesamten österlichen Zeit hingegen wird das <em>Regina cæli</em> gewöhnlich stehend gebetet.</p>
			<ul class="haltung" aria-label="Gebetshaltung beim Angelus und Regina cæli">
				{#each haltung as h (h.wann)}
					<li class={['haltung-row', { stehend: h.stehend }]}>
						<span class="haltung-wann">{h.wann}</span>
						<span class="haltung-gebet">{h.gebet}</span>
						<span class="haltung-wie">{h.wie}</span>
					</li>
				{/each}
			</ul>

			<blockquote class="quote-latin">
				<p><span lang="la">Hæc est dies, quam fecit Dominus: exsultemus et lætemur in ea.</span> &mdash; Dies ist der Tag, den der Herr gemacht hat; wir wollen jubeln und uns seiner freuen!</p>
				<cite><ScriptureRef reference="Ps 118, 24" /> (Vulgata 117, 24)</cite>
			</blockquote>
		</div>

		<!-- B — Zeugnis der ersten Christen -->
		<div class="part" id="zeugnis">
			<span class="part-tag">B &middot; Zeugnis der ersten Christen</span>
			<p>Von den ersten Anfängen an haben die Christen den Sonntag geheiligt. Das Johannesevangelium berichtet, wie am ersten Ostersonntagabend der Auferstandene den Jüngern erschien und wie sie acht Tage später, am zweiten Ostersonntag, wieder versammelt waren — diesmal mit Thomas.</p>
			<blockquote class="quote-scripture">
				<p>Als es nun Abend war an jenem ersten Wochentag und die Türen dort, wo die Jünger sich aufhielten, aus Furcht vor den Juden verschlossen waren, kam Jesus, trat in ihre Mitte und sprach zu ihnen: ‚Friede sei euch!' Nach diesen Worten zeigte er ihnen die Hände und die Seite. … Thomas aber, einer von den Zwölfen, genannt Didymus, war nicht bei ihnen, als Jesus kam. Die anderen Jünger sagten nun zu ihm: ‚Wir haben den Herrn gesehen!' … Acht Tage darauf waren seine Jünger wieder drinnen im Hause und Thomas mit ihnen. Da kam Jesus bei verschlossenen Türen, trat in ihre Mitte und sprach: ‚Friede sei euch!' Dann sprach er zu Thomas: …</p>
				<cite><ScriptureRef reference="Joh 20, 19-27" /></cite>
			</blockquote>
			<p>Weitere Zeugnisse für die urchristliche Glaubenspraxis finden sich in der Apostelgeschichte, in den Paulusbriefen und in der Offenbarung — und bald darauf bei den ersten Vätern:</p>

			<ol class="kette">
				<li class="kette-glied">
					<span class="kette-quelle">Apostelgeschichte</span>
					<p class="kette-wort">Als wir am ersten Tag der Woche zum Brotbrechen versammelt waren, sprach Paulus zu ihnen.</p>
					<cite><ScriptureRef reference="Apg 20, 7" /></cite>
				</li>
				<li class="kette-glied">
					<span class="kette-quelle">Erster Korintherbrief</span>
					<p class="kette-wort">Am ersten Tag der Woche lege ein jeder von euch etwas für sich als Ersparnis zurück, wie es ihm gelegen ist.</p>
					<cite><ScriptureRef reference="1 Kor 16, 2" /></cite>
				</li>
				<li class="kette-glied">
					<span class="kette-quelle">Offenbarung</span>
					<p class="kette-prosa">Johannes berichtet, er sei <em>„am Tag des Herrn"</em> vom Geist ergriffen worden.</p>
					<cite><ScriptureRef reference="Offb 1, 9-10" /></cite>
				</li>
				<li class="kette-glied">
					<span class="kette-quelle">Hebräerbrief</span>
					<p class="kette-prosa">Paulus mahnt zur gemeinsamen Versammlung:</p>
					<p class="kette-wort">Bleiben wir unserer Zusammenkunft nicht fern, wie es einigen zur Gewohnheit geworden ist, sondern ermuntern wir einander.</p>
					<cite><ScriptureRef reference="Hebr 10, 25" /></cite>
				</li>
				<li class="kette-glied vater">
					<span class="kette-quelle">Didache, spätes 1. oder frühes 2. Jahrhundert</span>
					<p class="kette-wort">Am Herrentag des Herrn (<span lang="grc">κατὰ κυριακὴν δὲ κυρίου</span>) kommt zusammen, brecht das Brot und sagt Dank, nachdem ihr zuvor eure Verfehlungen bekannt habt, damit euer Opfer rein sei.</p>
					<cite>Didache 14</cite>
				</li>
				<li class="kette-glied vater">
					<span class="kette-quelle">hl. Ignatius von Antiochien, um 110</span>
					<p class="kette-wort">Die nach alter Ordnung lebten, sind zu neuer Hoffnung gelangt; sie halten nicht mehr den Sabbat, sondern leben nach dem Herrentag, an dem auch unser Leben durch ihn und seinen Tod aufgegangen ist.</p>
					<cite>Brief an die Magnesier 9, 1; vgl. <CccRef n={2175} /></cite>
				</li>
			</ol>
		</div>

		<!-- C — Der Sinn des christlichen Sonntags -->
		<div class="part" id="sinn">
			<span class="part-tag">C &middot; Der Sinn des christlichen Sonntags</span>
			<p>Soll die heutige Christenheit sich aus ihrer Totenstarre erheben und wieder lebendig werden, ist es unbedingt notwendig, den Sinn der Sonntagsheiligung tief zu verstehen und das erste Kirchengebot wieder als selbstverständlich im christlichen Leben zu verankern.</p>
			<p class="callout-key">Für uns Christen ist der Sonntag der erste Tag der Woche und nicht der letzte Teil des Weekends.</p>

			<ol class="namen">
				{#each namen as na (na.id)}
					<li>
						<a class="namen-link" href={`#${na.id}`}>
							<span class="namen-icon"><na.icon size={20} strokeWidth={1.8} /></span>
							<span class="namen-name">{na.name}</span>
						</a>
					</li>
				{/each}
			</ol>
		</div>

		<div class="sinn" id="tag-des-herrn">
			<h3 class="sinn-head">
				<span class="sinn-icon"><Church size={18} strokeWidth={1.9} /></span>
				Tag des Herrn und Tag der Kirche
			</h3>
			<p>Schon früh nannte man den Sonntag den <em>Tag des Herrn</em>.</p>
			<div class="wort">
				<div class="wort-sprache">
					<span class="wort-lang">lateinisch</span>
					<span class="wort-wort" lang="la">Dominica</span>
				</div>
				<div class="wort-sprache">
					<span class="wort-lang">griechisch</span>
					<span class="wort-wort" lang="grc">Kyriake</span>
				</div>
				<span class="wort-pfeil" aria-hidden="true"><ArrowDown size={18} strokeWidth={1.8} /></span>
				<div class="wort-sprache kirche">
					<span class="wort-lang">von <em>kyriakón</em></span>
					<span class="wort-wort">Kirche</span>
					<span class="wort-sinn">die dem Kyrios Gehörende</span>
				</div>
			</div>
			<p>Im Lateinischen steht dafür das Wort <em>Dominica</em>. Im Griechischen ist dies nichts anderes als <em>Kyriake</em>. Damit verwandt ist das Wort <em>Kirche</em> (von <em>kyriakón</em>). Die Kirche selbst ist die <em>dem Kyrios Gehörende</em> geliebte Braut. — Der Sonntag als der <em>Tag des Herrn</em> ist der <em>Tag der Kirche</em>!</p>
		</div>

		<div class="sinn" id="tag-des-lichtes">
			<h3 class="sinn-head">
				<span class="sinn-icon"><Sun size={18} strokeWidth={1.9} /></span>
				Tag der Allerheiligsten Dreifaltigkeit und des Lichtes
			</h3>
			<p>Der Sonntag ist <em>Tag der Allerheiligsten Dreifaltigkeit</em>, weshalb bis heute im traditionellen Römischen Ritus an jedem gewöhnlichen Sonntag nach Epiphanie, in der Vorfastenzeit und nach Pfingsten die Präfation zu Ehren der Allerheiligsten Dreifaltigkeit gebetet wird.</p>
			<ol class="licht">
				<li class="licht-person">
					<span class="licht-icon"><Sun size={22} strokeWidth={1.8} /></span>
					<span class="licht-name">Gott, der Vater</span>
					<span class="licht-tag">erster Schöpfungstag</span>
					<span class="licht-text">Am ersten Schöpfungstag sprach Gott, der Vater: <em>„Es werde Licht!"</em> (<ScriptureRef reference="Gen 1, 3" />)</span>
				</li>
				<li class="licht-person">
					<span class="licht-icon"><Sunrise size={22} strokeWidth={1.8} /></span>
					<span class="licht-name">Gott, der Sohn</span>
					<span class="licht-tag">Ostersonntag</span>
					<span class="licht-text">Gleich der aufgehenden Sonne erfüllt Gott, der Sohn, den Ostersonntag mit dem hellen Lichtglanz seiner glorreichen Auferstehung.</span>
				</li>
				<li class="licht-person">
					<span class="licht-icon"><Flame size={22} strokeWidth={1.8} /></span>
					<span class="licht-name">Gott, der Heilige Geist</span>
					<span class="licht-tag">Pfingstsonntag</span>
					<span class="licht-text">Gott, der Heilige Geist, ist am Pfingstsonntag in der Gestalt feuriger Zungen auf die junge Kirche herabgekommen (vgl. <ScriptureRef reference="Apg 2" />).</span>
				</li>
			</ol>
			<p>Zwar ist der deutsche Name <em>Sonntag</em> heidnischen Ursprungs, doch wird aus dem heilsgeschichtlichen Zusammenhang von Schöpfung, Auferstehung und Pfingsten deutlich, dass auch er als <em>Tag des Lichtes</em> eine tiefe Berechtigung hat.</p>
			<p>Tatsächlich spricht schon um die Mitte des 2. Jahrhunderts der hl. Justinus in seiner ersten Apologie von dem <em>„nach der Sonne benannten Tag"</em> und gibt eine eindrückliche Schilderung des frühchristlichen Gottesdienstes:</p>
			<blockquote class="quote-saint">
				<p>An dem nach der Sonne benannten Tage findet die Zusammenkunft von allen, die in Städten oder auf dem Lande weilen, an einem gemeinsamen Ort statt. Es werden die Aufzeichnungen der Apostel und die Schriften der Propheten vorgelesen. … Wenn dann der Vorleser aufgehört hat, hält der Vorsteher eine Ansprache, in der er ermahnt und auffordert, diesen schönen Lehren und Beispielen nachzufolgen. Sodann stehen wir alle zusammen auf und schicken Gebete zum Himmel für uns selbst … und für alle anderen auf der ganzen Welt, auf dass wir würdig werden, … auch in Werken als gute … Beobachter der Gebote befunden zu werden, um so das ewige Heil zu erlangen. … Dann wird dem Vorsteher der Brüder Brot gebracht und ein Becher mit einer Mischung von Wasser und Wein. Dieser nimmt es, sendet durch den Namen des Sohnes und des Heiligen Geistes Lob und Preis zum Vater aller Dinge empor. … Ist er mit den Gebeten und der Danksagung zu Ende, stimmt das ganze anwesende Volk ein, indem es spricht: Amen. Nachdem der Vorsteher die Dankhandlung vollbracht und das ganze Volk eingestimmt hat, reichen die Diakone, wie sie bei uns heissen, jedem Anwesenden vom dankgesegneten Brot und vom mit Wasser vermischten Wein zum Genuss dar und bringen davon auch den Abwesenden.</p>
				<cite>vgl. Apol. I, 65 und 67</cite>
			</blockquote>
			<figure class="ablauf">
				<figcaption>Der Gottesdienst, wie ihn Justin schildert</figcaption>
				<ol>
					{#each justin as s (s)}
						<li>{s}</li>
					{/each}
				</ol>
			</figure>
		</div>

		<div class="sinn" id="tag-der-erloesung">
			<h3 class="sinn-head">
				<span class="sinn-icon"><Cross size={18} strokeWidth={1.9} /></span>
				Tag der Erlösung
			</h3>
			<div class="bund">
				<div class="bund-seite alt">
					<span class="bund-label">Sabbat</span>
					<span class="bund-satz">Erinnerung an die Befreiung aus Ägypten</span>
					<span class="bund-satz">Vorbild für die Grabesruhe des Erlösers</span>
				</div>
				<span class="bund-pfeil" aria-hidden="true"><ArrowRight size={20} strokeWidth={1.8} /></span>
				<div class="bund-seite neu">
					<span class="bund-label">Sonntag</span>
					<span class="bund-satz">Erinnerung an die Erlösungstat Jesu Christi</span>
					<span class="bund-satz">sakramentale Berührung mit dem Pascha-Mysterium</span>
				</div>
			</div>
			<p>Im Alten Bund befahl Gott die Heiligung des Sabbats zur Erinnerung an die Befreiung aus der ägyptischen Knechtschaft. Zugleich gilt die Sabbatruhe als Vorbild für die Grabesruhe des erwarteten Erlösers.</p>
			<p>Der christliche Sonntag ruft die Erlösungstat Jesu Christi nicht nur in Erinnerung, sondern bringt uns sakramental mit dem Pascha-Mysterium in Berührung.</p>
		</div>

		<div class="sinn" id="tag-der-hoffnung">
			<h3 class="sinn-head">
				<span class="sinn-icon"><Anchor size={18} strokeWidth={1.9} /></span>
				Tag der Besinnung und der Hoffnung
			</h3>
			<p>Über den täglichen Sorgen für das Zeitliche vergisst der Mensch nur zu leicht das eine wirklich Notwendige, nämlich die Sorge um das Heil seiner Seele.</p>
			<p>Deshalb sagt Jesus:</p>
			<blockquote class="quote-scripture">
				<p>Gebt acht, dass eure Herzen nicht belastet werden durch Rausch und Trunkenheit und irdische Sorgen.</p>
				<cite><ScriptureRef reference="Lk 21, 34" /></cite>
			</blockquote>
			<p>Und:</p>
			<blockquote class="quote-scripture">
				<p>Suchet zuerst sein Reich und seine Gerechtigkeit, und dies alles wird euch dazugegeben werden.</p>
				<cite><ScriptureRef reference="Mt 6, 33" /></cite>
			</blockquote>
			<blockquote class="quote-saint">
				<p>Damit der Mensch bei den vielen Sorgen des Lebens auf Gott und sein höchstes Ziel nicht vergesse und nicht verwildere, hat Gott befohlen, einen Tag in der Woche zu heiligen. … Die Feier des Ruhetages ist ein Vorbild unserer einstigen ewigen Ruhe im Himmel.</p>
				<cite>Spirago, S. 321</cite>
			</blockquote>
			<p>Die Feier des Sonntags weitet den Blick über alles Irdisch-zeitliche hinaus und nährt die christliche Hoffnung auf das ewige Leben.</p>
			<blockquote class="quote-church">
				<p>Der Sonntag erfüllt im Pascha Christi den geistlichen Sinn des jüdischen Sabbats und kündigt die ewige Ruhe des Menschen in Gott an.</p>
				<cite><CccRef n={2175} /></cite>
			</blockquote>
		</div>
	</section>
</div>
</KatecheseArticle>

<style>
	/* Gold carries the Sunday throughout: the fill of its tile and badges, and a
	   deeper tone for lines and text that must read on the page background. */
	.sonntag-page {
		--gold: var(--nord13);
		--gold-hover: light-dark(#e2bd6f, #f0d59e);
		--gold-ink: #2e3440;
		--gold-line: light-dark(#c9a24a, var(--nord13));
		--gold-text: light-dark(#8a6514, var(--nord13));
	}
	.sonntag-page :global(.c-gold) {
		--vc: light-dark(#9a7420, #c8a04f);
	}

	.part,
	.fall,
	.sinn,
	#verheissung,
	#stehen {
		scroll-margin-top: 4rem;
	}

	/* ============ Die Woche: vom siebten zum ersten Tag ============ */
	.woche {
		margin: 2.5rem 0 2rem;
		padding-top: 2.75rem;
		position: relative;
	}
	/* The arc runs from the Sabbath (right) back to Sunday (left). */
	.woche-bogen {
		--end: 24%;
		position: absolute;
		top: 0.9rem;
		left: calc(var(--end) / 2);
		right: calc(var(--end) / 2);
		height: 1.6rem;
		border: 1.5px dashed var(--gold-line);
		border-bottom: none;
		border-radius: 1.6rem 1.6rem 0 0;
	}
	.woche-bogen::after {
		content: '';
		position: absolute;
		left: -6px;
		bottom: -2px;
		border: 5.5px solid transparent;
		border-top: 8px solid var(--gold-line);
		border-bottom: 0;
	}
	.woche-bogen span {
		position: absolute;
		top: 0;
		left: 50%;
		transform: translate(-50%, -55%);
		padding: 0 0.6em;
		background: var(--color-bg-primary);
		font-style: italic;
		font-size: 0.95rem;
		color: var(--gold-text);
		white-space: nowrap;
	}
	.woche-tage {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: 24% repeat(5, 1fr) 24%;
		gap: 3px;
	}
	.wtag {
		margin: 0;
		display: grid;
		place-items: center;
		min-height: 7.5rem;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-sm);
	}
	.wtag-nr {
		font-family: serif;
		font-style: italic;
		font-size: 1.4rem;
		line-height: 1;
		color: var(--color-text-tertiary);
	}
	.wtag-link {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.2em;
		padding: 0.5rem 0.25rem;
		text-align: center;
		text-decoration: none;
		border-radius: var(--radius-sm);
		transition: background var(--transition-fast);
	}
	.wtag-name {
		font-weight: 700;
		font-size: 1.3rem;
		line-height: 1.1;
	}
	.wtag-note {
		font-size: 0.82rem;
		line-height: 1.3;
	}
	.wtag.sonntag {
		background: var(--gold);
	}
	.wtag.sonntag .wtag-link:hover {
		background: var(--gold-hover);
	}
	.wtag.sonntag .wtag-nr,
	.wtag.sonntag .wtag-name,
	.wtag.sonntag .wtag-note {
		color: var(--gold-ink);
	}
	.wtag.sonntag .wtag-nr,
	.wtag.sabbat .wtag-nr {
		font-size: 2.4rem;
	}
	/* The Sabbath as "shadow of what was to come": hatched, receding. */
	.wtag.sabbat {
		background:
			repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in oklab, var(--color-text-tertiary) 14%, transparent) 6px 7px),
			var(--color-bg-tertiary);
		outline: 1px solid color-mix(in oklab, var(--color-text-tertiary) 50%, transparent);
		outline-offset: -1px;
	}
	.wtag.sabbat .wtag-link:hover {
		background: color-mix(in oklab, var(--color-bg-elevated) 70%, transparent);
	}
	.wtag.sabbat .wtag-name {
		color: var(--color-text-secondary);
	}
	.wtag.sabbat .wtag-note {
		color: var(--color-text-tertiary);
	}
	.woche figcaption {
		margin: 1rem auto 0;
		max-width: 34rem;
		text-align: center;
		font-style: italic;
		line-height: 1.4;
		color: var(--color-text-secondary);
	}

	/* ============ Drei Motive des Sabbats ============ */
	.motive {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin: 1rem 0 1.5rem;
	}
	.motiv {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2em;
		text-align: center;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-top: 3px solid var(--vc);
		border-radius: var(--radius-md);
		padding: 1rem 0.6rem;
		color: var(--color-text-primary);
		text-decoration: none;
		transition: scale var(--transition-fast), box-shadow var(--transition-fast);
	}
	.motiv:hover {
		scale: 1.02;
		box-shadow: var(--shadow-hover);
	}
	.motiv-icon {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--vc) 14%, var(--color-surface));
		color: var(--vc);
		margin-bottom: 0.25rem;
	}
	.motiv-name {
		font-weight: 600;
		line-height: 1.3;
	}
	.motiv-note {
		font-style: italic;
		font-size: 0.85rem;
		line-height: 1.35;
		color: var(--color-text-secondary);
	}

	/* ============ κύριος τοῦ σαββάτου ============ */
	.kyrios {
		margin: 1.5rem 0;
		padding: 1.5rem 1rem;
		text-align: center;
		border-top: 1px solid var(--gold-line);
		border-bottom: 1px solid var(--gold-line);
	}
	.kyrios-gr {
		display: block;
		font-family: serif;
		font-size: clamp(1.9rem, 4vw + 0.6rem, 2.75rem);
		line-height: 1.15;
		color: var(--vc);
	}
	.kyrios figcaption {
		margin-top: 0.4rem;
		font-style: italic;
		font-size: 1.1rem;
		color: var(--color-text-secondary);
	}
	.kyrios figcaption span {
		margin-left: 0.6em;
		font-style: normal;
		font-size: 0.7rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}

	/* ============ Sechs Streitfälle ============ */
	.faelle {
		list-style: none;
		margin: 1rem 0 2rem 15px;
		padding: 0;
		border-left: 2px solid color-mix(in oklab, var(--vc) 40%, transparent);
	}
	.faelle li {
		margin: 0;
	}
	.faelle-link {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.6rem;
		padding: 0.3rem 1rem;
		color: var(--color-text-primary);
		text-decoration: none;
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
		transition: background var(--transition-fast);
	}
	.faelle-link:hover {
		background: var(--color-bg-secondary);
	}
	.faelle-n {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--vc);
		color: #fff;
		font-size: 0.8rem;
		font-weight: 700;
		margin-left: calc(-1rem - 15px);
		box-shadow: 0 0 0 3px var(--color-bg-primary);
	}
	.faelle-name {
		font-style: italic;
		font-size: 1.05rem;
		line-height: 1.3;
	}
	.faelle-ref,
	.fall-ref,
	.minori-ref {
		font-size: 0.72rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		font-weight: 400;
		color: var(--color-text-tertiary);
		white-space: nowrap;
	}

	.fall {
		margin-top: 2rem;
	}
	.fall-head {
		display: grid;
		grid-template-columns: auto 1fr;
		grid-template-areas: 'n title' 'n ref';
		column-gap: 0.6rem;
		align-items: center;
		margin: 0 0 0.6rem;
		padding-bottom: 0.4rem;
		border-bottom: 1px solid var(--gold-line);
	}
	.fall-n {
		grid-area: n;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--vc) 14%, var(--color-surface));
		color: var(--vc);
		font-size: 0.9rem;
	}
	.fall-title {
		grid-area: title;
	}
	.fall-ref {
		grid-area: ref;
		white-space: normal;
	}

	/* Short sayings: one per line, reference flush right. */
	.logia {
		list-style: none;
		margin: 1rem 0;
		padding: 0.25rem 0 0.25rem 1rem;
		border-left: 3px solid var(--blue);
	}
	.logia li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		column-gap: 1rem;
		margin: 0;
		padding: 0.3em 0;
	}
	.logia q {
		quotes: none;
		flex: 1 1 22rem;
		font-style: italic;
		font-size: 1.05rem;
		line-height: 1.4;
		color: var(--color-text-primary);
	}
	.logia cite {
		font-style: normal;
		font-size: 0.72rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
		white-space: nowrap;
	}
	/* The hostile reaction: set apart in red. */
	.logia .reaktion q {
		color: var(--red);
	}

	/* ============ Vom Geringeren auf das Grössere ============ */
	.minori {
		margin: 2rem 0;
		padding: 1rem 1rem 0.6rem;
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
	}
	.minori-head {
		display: block;
		font-size: 0.72rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		font-weight: 700;
		color: var(--gold-text);
		margin-bottom: 0.6rem;
	}
	.minori-body {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
	}
	.minori-faelle {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.minori-faelle li {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0.25rem 0.6rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		line-height: 1.35;
	}
	.minori-pfeil {
		display: flex;
		color: var(--gold-line);
	}
	.minori-schluss {
		margin: 0;
		font-style: italic;
		font-size: 1.25rem;
		line-height: 1.35;
	}
	.minori-schluss strong {
		color: var(--red);
		font-weight: 600;
	}
	.minori figcaption {
		margin-top: 0.6rem;
		padding-top: 0.4rem;
		border-top: 1px solid var(--color-border);
		font-style: italic;
		font-size: 0.85rem;
		color: var(--color-text-tertiary);
	}

	/* ============ Kleines Ostern, kleines Pfingsten ============ */
	.feste {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		margin: 0.6rem 0 1.5rem;
	}
	.fest {
		display: grid;
		grid-template-columns: auto 1fr;
		grid-template-areas: 'icon name' 'icon desc';
		column-gap: 0.6rem;
		align-items: center;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		padding: 0.6rem 1rem;
	}
	.fest-icon {
		grid-area: icon;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--gold);
		color: var(--gold-ink);
	}
	.fest-name {
		grid-area: name;
		font-style: italic;
		font-weight: 600;
		font-size: 1.05rem;
	}
	.fest-desc {
		grid-area: desc;
		font-size: 0.85rem;
		line-height: 1.35;
		color: var(--color-text-secondary);
	}

	/* ============ Gebetshaltung ============ */
	.haltung {
		list-style: none;
		margin: 1rem 0 1.5rem;
		padding: 0;
		border-top: 1px solid var(--color-border);
	}
	.haltung-row {
		display: grid;
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) 6rem;
		align-items: baseline;
		gap: 0.6rem;
		margin: 0;
		padding: 0.4rem;
		border-bottom: 1px solid var(--color-border);
	}
	.haltung-wann {
		color: var(--color-text-secondary);
	}
	.haltung-gebet {
		font-style: italic;
		font-size: 1.05rem;
	}
	.haltung-wie {
		justify-self: end;
		font-size: 0.72rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.haltung-row.stehend .haltung-wie {
		color: var(--gold-text);
		font-weight: 700;
	}

	/* ============ Zeugenkette ============ */
	.kette {
		list-style: none;
		margin: 1rem 0 1.5rem 6px;
		padding: 0;
		border-left: 2px solid var(--gold-line);
	}
	.kette-glied {
		position: relative;
		margin: 0;
		padding: 0 0 1.5rem 1.5rem;
	}
	.kette-glied:last-child {
		padding-bottom: 0.25rem;
	}
	.kette-glied::before {
		content: '';
		position: absolute;
		left: -7px;
		top: 0.35em;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--color-bg-primary);
		border: 2px solid var(--blue);
	}
	.kette-glied.vater::before {
		border-color: var(--gold-line);
		background: var(--gold-line);
	}
	.kette-quelle {
		display: block;
		font-size: 0.72rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		font-weight: 700;
		color: var(--gold-text);
		margin-bottom: 0.25rem;
	}
	.kette-wort {
		margin: 0 0 0.25rem;
		font-style: italic;
		font-size: 1.05rem;
		line-height: 1.45;
	}
	.kette-prosa {
		margin: 0 0 0.25rem;
	}
	.kette-glied cite {
		font-size: 0.85rem;
		color: var(--color-text-tertiary);
	}

	/* ============ Vier Namen ============ */
	.namen {
		list-style: none;
		margin: 1.5rem 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
	}
	.namen li {
		margin: 0;
	}
	.namen-link {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		text-align: center;
		padding: 1rem 0.4rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		color: var(--color-text-primary);
		text-decoration: none;
		transition: scale var(--transition-fast), box-shadow var(--transition-fast);
	}
	.namen-link:hover {
		scale: 1.02;
		box-shadow: var(--shadow-hover);
	}
	.namen-icon {
		width: 38px;
		height: 38px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--vc);
		color: var(--color-text-on-primary);
	}
	.namen-name {
		font-style: italic;
		font-size: 0.95rem;
		line-height: 1.25;
	}

	.sinn {
		margin-top: 2.5rem;
	}
	.sinn-head {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 0.6rem;
		padding-bottom: 0.4rem;
		border-bottom: 1px solid var(--gold-line);
	}
	.sinn-icon {
		flex-shrink: 0;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--vc) 14%, var(--color-surface));
		color: var(--vc);
	}

	/* ============ Dominica · Kyriake → Kirche ============ */
	.wort {
		display: grid;
		grid-template-columns: 1fr 1fr;
		justify-items: center;
		row-gap: 0.4rem;
		column-gap: 0.6rem;
		margin: 1.5rem auto;
		max-width: 26rem;
	}
	.wort-sprache {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 100%;
		padding: 0.4rem 0.6rem;
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
	}
	.wort-lang {
		font-size: 0.65rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.wort-lang em {
		text-transform: none;
		letter-spacing: 0;
		font-size: 0.85rem;
	}
	.wort-wort {
		font-style: italic;
		font-weight: 600;
		font-size: 1.3rem;
		color: var(--vc);
	}
	.wort-pfeil {
		grid-column: 1 / -1;
		display: flex;
		color: var(--gold-line);
	}
	.wort-sprache.kirche {
		grid-column: 1 / -1;
		background: var(--color-surface);
		border-color: var(--gold-line);
		padding: 0.6rem;
	}
	.wort-sprache.kirche .wort-wort {
		font-size: 1.7rem;
		font-style: normal;
		font-weight: 500;
		line-height: 1.1;
	}
	.wort-sinn {
		font-style: italic;
		color: var(--color-text-secondary);
	}

	/* ============ Dreifaltigkeit und Licht ============ */
	.licht {
		list-style: none;
		margin: 1.5rem 0 1rem;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
	}
	.licht-person {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15em;
		margin: 0;
		padding: 1rem 0.6rem;
		text-align: center;
		background: color-mix(in oklab, var(--gold) 9%, var(--color-surface));
		border: 1px solid color-mix(in oklab, var(--gold) 35%, var(--color-border));
		border-radius: var(--radius-md);
	}
	.licht-icon {
		width: 42px;
		height: 42px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--gold);
		color: var(--gold-ink);
		margin-bottom: 0.25rem;
	}
	.licht-name {
		font-weight: 600;
		line-height: 1.3;
	}
	.licht-tag {
		font-size: 0.65rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--gold-text);
	}
	.licht-text {
		font-style: italic;
		font-size: 0.85rem;
		line-height: 1.4;
		color: var(--color-text-secondary);
	}

	/* ============ Justin: Ablauf ============ */
	.ablauf {
		margin: 1.5rem 0;
		padding: 1rem;
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
	}
	.ablauf figcaption {
		font-size: 0.72rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		font-weight: 700;
		color: var(--gold-text);
		margin-bottom: 0.6rem;
	}
	.ablauf ol {
		list-style: none;
		counter-reset: ablauf;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: 1fr 1fr;
		grid-template-rows: repeat(4, auto);
		grid-auto-flow: column;
		gap: 0.25rem 1rem;
	}
	.ablauf li {
		counter-increment: ablauf;
		display: grid;
		grid-template-columns: 1.6rem 1fr;
		align-items: baseline;
		margin: 0;
		line-height: 1.4;
	}
	.ablauf li::before {
		content: counter(ablauf);
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--gold-text);
	}

	/* ============ Sabbat → Sonntag ============ */
	.bund {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: stretch;
		gap: 0.6rem;
		margin: 1rem 0 1.5rem;
	}
	.bund-seite {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.6rem 1rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
	}
	.bund-seite.alt {
		background: var(--color-bg-tertiary);
	}
	.bund-seite.neu {
		background: var(--color-surface);
		border-top: 3px solid var(--gold);
	}
	.bund-label {
		font-weight: 700;
		font-size: 1.3rem;
		line-height: 1.1;
	}
	.bund-seite.alt .bund-label {
		color: var(--color-text-secondary);
	}
	.bund-satz {
		font-size: 0.85rem;
		line-height: 1.35;
		color: var(--color-text-secondary);
	}
	.bund-pfeil {
		align-self: center;
		display: flex;
		color: var(--gold-line);
	}

	/* ============ Mobile ============ */
	@media (max-width: 760px) {
		.namen {
			grid-template-columns: 1fr 1fr;
		}
		.ablauf ol {
			grid-template-columns: 1fr;
			grid-template-rows: none;
			grid-auto-flow: row;
		}
	}
	@media (max-width: 640px) {
		.woche-tage {
			grid-template-columns: 30% repeat(5, 1fr) 30%;
		}
		.woche-bogen {
			--end: 30%;
		}
		.wtag {
			min-height: 6rem;
		}
		.wtag-note {
			display: none;
		}
		.wtag-name {
			font-size: 1.1rem;
		}
		.wtag-nr {
			font-size: 1rem;
		}
		.wtag.sonntag .wtag-nr,
		.wtag.sabbat .wtag-nr {
			font-size: 1.8rem;
		}
		.motive,
		.feste,
		.licht {
			grid-template-columns: 1fr;
		}
		.motiv,
		.licht-person {
			display: grid;
			grid-template-columns: auto 1fr;
			column-gap: 0.6rem;
			row-gap: 0;
			justify-items: start;
			text-align: left;
			align-items: center;
		}
		.motiv > *,
		.licht-person > * {
			grid-column: 2;
		}
		.motiv > .motiv-icon,
		.licht-person > .licht-icon {
			grid-column: 1;
			grid-row: 1 / span 3;
			margin: 0;
		}
		.minori-body,
		.bund {
			grid-template-columns: 1fr;
		}
		.minori-pfeil,
		.bund-pfeil {
			justify-self: center;
			transform: rotate(90deg);
		}
		.haltung-row {
			grid-template-columns: 1fr auto;
			row-gap: 0;
		}
		.haltung-wann {
			grid-column: 1 / -1;
			font-size: 0.85rem;
		}
		.faelle-link {
			grid-template-columns: auto 1fr;
		}
		.faelle-ref {
			display: none;
		}
	}
</style>
