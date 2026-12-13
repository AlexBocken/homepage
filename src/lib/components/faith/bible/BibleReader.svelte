<script lang="ts">
	/**
	 * The reading view: one chapter, the translator's notes in the margin on
	 * wide screens and under the verse on phones (a marker opens them as a
	 * sheet there), and hover peeks for the cross-references. Preferences
	 * (translation, Latin line, parallel columns, where the notes go, text
	 * size) arrive from the server's cookie read, so the SSR markup already
	 * matches them, and go back into the cookie on change.
	 */
	import { onMount, tick } from 'svelte';
	import { afterNavigate, goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { m, type FaithLang } from '#lib/js/faithI18n.ts';
	import { CANON, CANON_BY_TESTAMENT, bookName } from '#lib/faith/bibleCanon.ts';
	import { bookSlug, parseReference, parseSearchQuery } from '#lib/faith/bibleText.ts';
	import { stripMarkers } from '#lib/faith/bibleText.ts';
	import { PREFS_COOKIE, PREFS_STORAGE, SIZES, DEFAULT_AUTHORS, AUTHORS_FATHERS, AUTHORS_ALL, COMMENTARY_LANGS, authorShown, parsePrefs, prefsCookieValue, type BiblePrefs, type CommentaryLang, type NotesMode, type Translation } from '#lib/faith/biblePrefs.ts';
	import type { ReaderChapter, SearchHit } from '#lib/server/bibleBooks.ts';
	import { fetchPassage, type Passage } from '#lib/faith/passages.ts';
	import ReferencePeeks from './ReferencePeeks.svelte';
	import FatherRow from './FatherRow.svelte';
	import FatherAvatar from './FatherAvatar.svelte';
	import { fatherById, fatherLabel, type Father } from '#lib/faith/fathers.ts';
	import type { ChapterSummary, ChapterAuthor } from '#lib/server/commentary.ts';
	import Toggle from '#lib/components/Toggle.svelte';
	import Users from '@lucide/svelte/icons/users';
	import BookMarked from '@lucide/svelte/icons/book-marked';
	import VerseText from './VerseText.svelte';
	import NoteText from './NoteText.svelte';
	import SlowSpinner from './SlowSpinner.svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Search from '@lucide/svelte/icons/search';
	import Columns2 from '@lucide/svelte/icons/columns-2';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import X from '@lucide/svelte/icons/x';
	import Check from '@lucide/svelte/icons/check';
	import StreakAura from '#lib/components/faith/StreakAura.svelte';
	import { fade } from 'svelte/transition';
	import type { ReadingState } from '#lib/server/bibleReading.ts';
	import { WPM, chapterKey, chapterWords, type ReaderLang } from '#lib/faith/readingPlan.ts';
	import { localDateStr } from '#lib/js/localDate.ts';
	import { cccPath } from '#lib/faith/cccText.ts';
	import { toast } from '#lib/js/toast.svelte.ts';

	interface Props {
		lang: FaithLang;
		faithLang: string;
		bibleLang: string;
		chapter: ReaderChapter;
		availableBooks: string[];
		prefs: BiblePrefs;
		/** Signed-in readers only: read flag, streak, the plan's view of today. */
		reading?: ReadingState | null;
		/** The calendar day the server used, YYYY-MM-DD. */
		today?: string;
		/** Who commented where in this chapter (the Church Fathers layer). */
		commentary?: ChapterSummary | null;
		/** Verse → the Catechism paragraphs whose footnotes cite it. */
		ccc?: Record<string, number[]>;
	}
	const { lang, faithLang, bibleLang, chapter, availableBooks, prefs, reading = null, today = '', commentary = null, ccc = {} }: Props = $props();
	const cccLabelFor = $derived(lang === 'en' ? 'CCC' : lang === 'la' ? 'CEC' : 'KKK');
	const t = $derived(m[lang]);

	// Preferences, seeded from the cookie the server read. A reader from before
	// the cookie still has them in localStorage; those are adopted once.
	// svelte-ignore state_referenced_locally
	const initial = prefs;
	let tr = $state<Translation>(initial.tr);
	let latin = $state(initial.latin);
	let parallel = $state(initial.parallel);
	let notesMode = $state<NotesMode>(initial.notes);
	let sizeIdx = $state(initial.size);
	let fathers = $state(initial.fathers);
	let authors = $state<string[]>(initial.authors);
	let minor = $state(initial.minor);
	let bar = $state(initial.bar);
	/** The Catechism's citations under a verse; off unless the reader asks. */
	let cited = $state(initial.ccc);
	let langs = $state<CommentaryLang[]>(initial.langs);

	onMount(() => {
		if (document.cookie.includes(`${PREFS_COOKIE}=`)) return;
		try {
			const legacy = parsePrefs(localStorage.getItem(PREFS_STORAGE), initial);
			tr = legacy.tr;
			latin = legacy.latin;
			parallel = legacy.parallel;
			notesMode = legacy.notes;
			sizeIdx = legacy.size;
			fathers = legacy.fathers;
			authors = legacy.authors;
			minor = legacy.minor;
			bar = legacy.bar;
			cited = legacy.ccc;
			langs = legacy.langs;
		} catch {
			// no storage, the server's defaults stand
		}
	});
	$effect(() => {
		const snapshot: BiblePrefs = { tr, trFor: lang, trs: initial.trs, latin, parallel, notes: notesMode, size: sizeIdx, fathers, authors, minor, bar, ccc: cited, langs };
		const json = prefsCookieValue(snapshot);
		document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(json)}; path=/; max-age=31536000; SameSite=Lax`;
		// The reader's UTC offset, so the server can work out its calendar day
		// on every load; the old date cookie went stale overnight and is dropped.
		document.cookie = `bible_tz=${new Date().getTimezoneOffset()}; path=/; max-age=31536000; SameSite=Lax`;
		document.cookie = 'bible_day=; path=/; max-age=0; SameSite=Lax';
		try {
			localStorage.setItem(PREFS_STORAGE, json);
		} catch {
			// private mode; the cookie carries it
		}
	});

	// A translation the chapter lacks falls back to Allioli rather than to nothing.
	const effectiveTr = $derived<Translation>(
		tr === 'drb' && !chapter.has.english ? 'allioli' : tr === 'vulgata' && !chapter.has.latin ? 'allioli' : tr
	);
	const primaryLang = $derived(effectiveTr === 'drb' ? 'en' : effectiveTr === 'vulgata' ? 'la' : 'de');
	const showLatinLine = $derived(latin && effectiveTr !== 'vulgata' && chapter.has.latin);
	const showParallel = $derived(parallel && effectiveTr !== 'vulgata' && chapter.has.latin);
	const trLabel = $derived(
		effectiveTr === 'allioli' ? 'Allioli 1914' : effectiveTr === 'vulgata' ? 'Vulgata Clementina' : 'Douay-Rheims 1899'
	);
	const heading = $derived(
		effectiveTr === 'drb' ? chapter.book.canon?.en ?? chapter.book.name : effectiveTr === 'vulgata' ? chapter.book.canon?.la ?? chapter.book.name : chapter.book.name
	);
	// The heading above names the book as its edition does; everything around
	// it — the sidebar, the sheets, the peeks, the toasts — names it in the
	// reader's language, so an English reader of the Allioli still sees
	// "1 Kings" in the chrome and not "1 Samuel".
	const bookLabel = $derived(chapter.book.canon?.[lang] ?? chapter.book.name);
	// Allioli and Challoner both annotate; the Vulgate has no notes.
	const notesAvailable = $derived(effectiveTr !== 'vulgata');
	const notesLang = $derived(effectiveTr === 'drb' ? 'en' : 'de');
	const notesOf = (v: ReaderChapter['verses'][number]) => (effectiveTr === 'drb' ? v.footnotesEn : v.footnotes);
	const notedVerses = $derived(chapter.verses.filter((v) => notesOf(v).length > 0));
	const activeIntro = $derived(effectiveTr === 'drb' ? chapter.introEn : effectiveTr === 'allioli' ? chapter.intro : null);
	const passageSource = $derived(lang === 'en' ? 'Douay-Rheims' : lang === 'la' ? 'Vulgata Clementina' : 'Allioli');

	/* ---------- the controls without script ---------- */
	// The address a rail control leads to with no script running: this one
	// preference, which the Bible layout's load writes into the cookie before
	// sending the reader back here (see PREF_PARAMS). With script, every
	// control calls preventDefault and sets the state directly — the href is
	// the fallback, never the mechanism. The display form under the summary
	// sends them all at once, the way the settings sheet would.
	const prefHref = (key: string, value: string | number | boolean) => `?${key}=${value === true ? 1 : value === false ? 0 : value}`;
	const translations = $derived<[Translation, string, boolean][]>([
		['allioli', 'Allioli', true],
		['vulgata', 'Vulgata', chapter.has.latin],
		['drb', 'Douay-Rheims', chapter.has.english]
	]);
	/** The Latin line and the parallel column have nothing to show. */
	const latinOff = $derived(effectiveTr === 'vulgata' || !chapter.has.latin);

	function href(book: string, ch: number, verse?: number): string {
		const path = resolve('/[faithLang=faithLang]/[bible=bibleLang]/[book]/[[chapter]]', {
			faithLang,
			bible: bibleLang,
			book,
			chapter: String(ch)
		});
		// The fragment is the verse element's id, so the link lands without script.
		return verse ? `${path}#v${verse}` : path;
	}
	/* The addresses behind the references, for a reader without script: a
	 * cross-reference goes to its chapter and verse, "V. 12" to that verse,
	 * "Anm. 12" to the verse the note hangs on, and a note of another chapter
	 * to that chapter. With script the peek opens instead. */
	const refHref = (reference: string): string | undefined => {
		const p = parseReference(reference);
		return p ? href(bookSlug(p.book), p.chapter, p.from) : undefined;
	};
	const verseHref = (verse: number) => `#v${verse}`;
	const noteHref = (number: number, target?: { book: string; chapter: number }): string | undefined => {
		if (target && (target.book !== chapter.book.slug || target.chapter !== chapter.chapter)) return `${href(target.book, target.chapter)}#anm-${number}`;
		const v = verseOfNote(number);
		return v === undefined ? undefined : `#v${v}`;
	};
	// Before the first chapter comes the book's own page, with its introduction.
	const bookHref = $derived(resolve('/[faithLang=faithLang]/[bible=bibleLang]/[book]/[[chapter]]', { faithLang, bible: bibleLang, book: chapter.book.slug, chapter: undefined }));
	const prevHref = $derived(chapter.chapter > 1 ? href(chapter.book.slug, chapter.chapter - 1) : bookHref);
	// After the last chapter comes another book: where the plan goes next when
	// this chapter is part of it and it leaves the book, else the canon's next
	// imported book. Revelation is the end of the line.
	const nextBook = $derived.by((): { slug: string; ch: number } | null => {
		if (chapter.chapter < chapter.book.chapters) return null;
		const planNext = reading?.plan?.inPlan ? reading.plan.next : null;
		if (planNext && planNext.slug !== chapter.book.slug) return planNext;
		const i = availableBooks.indexOf(chapter.book.slug);
		const slug = i >= 0 ? availableBooks[i + 1] : undefined;
		return slug ? { slug, ch: 1 } : null;
	});
	const nextBookLabel = $derived(nextBook ? `${bookName(nextBook.slug, lang)} ${nextBook.ch}` : '');
	const nextHref = $derived(
		chapter.chapter < chapter.book.chapters ? href(chapter.book.slug, chapter.chapter + 1) : nextBook ? href(nextBook.slug, nextBook.ch) : null
	);

	/* ---------- marginalia layout ---------- */
	let textEl = $state<HTMLElement>();
	let notesEl = $state<HTMLElement>();
	let wide = $state(false);
	onMount(() => {
		const mq = window.matchMedia('(min-width: 1024px)');
		const apply = () => (wide = mq.matches);
		apply();
		mq.addEventListener('change', apply);
		return () => mq.removeEventListener('change', apply);
	});
	// Whether the notes column exists in the markup. Wide or not is CSS's call,
	// so the server renders the same thing the client shows.
	const marginNotes = $derived(notesMode === 'margin' && notesAvailable);

	// First paint comes from CSS alone: the column of note groups (`.ngs`) is
	// anchored to the first annotated verse (`anchor-name` on the verse,
	// `position-anchor` on the column), and the groups stack below it in
	// flow with a small gap — never overlapping, whatever the server could
	// not measure. After hydration this spreads them out: each group goes
	// beside its own verse, or below the previous group where that would
	// collide (`.placed`). Browsers without anchor positioning start the
	// stack at the top of the column instead.
	//
	// An anchor is only valid inside the positioned element's containing
	// block, so that block has to be `.page`, which holds the verses too:
	// the aside is not positioned, and the column takes its horizontal
	// extent from the aside by a second anchor (see the `.ngs` rule).
	function layoutNotes() {
		if (!textEl || !notesEl || !marginNotes) return;
		const col = notesEl.querySelector<HTMLElement>('.ngs');
		if (!col) return;
		const base = col.getBoundingClientRect().top;
		const groups = [...col.querySelectorAll<HTMLElement>('.ng')];
		// Targets first: a group's height is the same in flow and pinned.
		const tops: number[] = [];
		let floor = 0;
		for (const g of groups) {
			const v = textEl.querySelector<HTMLElement>(`#v${g.dataset.v}`);
			const want = v ? v.getBoundingClientRect().top - base : floor;
			const top = Math.max(want, floor);
			tops.push(top);
			floor = top + g.offsetHeight + 10;
		}
		if (!notesEl.classList.contains('placed')) {
			// Leaving the stack: pin every group where it already is, without
			// a transition, so the move to its verse below is what animates.
			const from = groups.map((g) => g.offsetTop);
			groups.forEach((g, i) => {
				g.style.transition = 'none';
				g.style.top = `${from[i]}px`;
			});
			notesEl.classList.add('placed');
			void col.offsetHeight;
			for (const g of groups) g.style.transition = '';
		}
		groups.forEach((g, i) => (g.style.top = `${tops[i]}px`));
		notesEl.style.minHeight = `${col.getBoundingClientRect().top - notesEl.getBoundingClientRect().top + floor}px`;
	}
	$effect(() => {
		notesEl?.classList.remove('placed');
		if (!textEl || !marginNotes || !wide) return;
		// Re-run whenever the text column changes size or the chapter/mode does.
		void chapter;
		void effectiveTr;
		void showLatinLine;
		void showParallel;
		void sizeIdx;
		const ro = new ResizeObserver(() => layoutNotes());
		ro.observe(textEl);
		tick().then(layoutNotes);
		return () => ro.disconnect();
	});

	/* ---------- footnote markers ---------- */
	let litNote = $state<{ v: number; n: number } | null>(null);
	function markerHover(v: number, n: number | null) {
		if (!wide) return;
		litNote = n === null ? null : { v, n };
	}
	function markerClick(v: number, n: number) {
		if (!wide || notesMode === 'hidden') {
			openSheet({ kind: 'notes', verse: v, number: n });
			return;
		}
		litNote = { v, n };
		const target = document.getElementById(notesMode === 'inline' ? `in-${v}-${n}` : `n-${v}-${n}`);
		target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}

	/* ---------- peeks: the shared ReferencePeeks does the windows ---------- */
	let peeks = $state<ReturnType<typeof ReferencePeeks> | undefined>();
	let readerEl = $state<HTMLElement>();
	const onRef = (reference: string, el: HTMLElement) => peeks?.openRef(reference, el);
	const onVerseRef = (verse: number, el: HTMLElement, to?: number) => peeks?.openVerse(verse, el, to);
	/** The verse a footnote of this chapter hangs on — the notes are numbered per chapter. */
	const verseOfNote = (number: number) => chapter.verses.find((v) => notesOf(v).some((f) => f.number === number))?.verse;
	/** "Anm. 12" in a footnote: the note of this chapter, as if its marker were tapped;
	 * "[Mt 7,Anm.32]": that chapter, opened on the note (see highlightTarget). */
	function onNoteRef(number: number, _el: HTMLElement, target?: { book: string; chapter: number }) {
		if (target && (target.book !== chapter.book.slug || target.chapter !== chapter.chapter)) {
			void goto(`${href(target.book, target.chapter)}#anm-${number}`);
			return;
		}
		const v = verseOfNote(number);
		if (v !== undefined) markerClick(v, number);
	}
	/** Verses `verse` to `to` of this chapter, a few at most. */
	function versesOf(verse: number, to?: number) {
		const end = to && to > verse ? to : verse;
		const picked = chapter.verses.filter((x) => x.verse >= verse && x.verse <= end).slice(0, 8);
		return { picked: picked.map((x) => ({ verse: x.verse, text: stripMarkers(x.german || x.english || '') })), more: end - verse + 1 > picked.length };
	}
	function verseOf(verse: number, to?: number) {
		const { picked, more } = versesOf(verse, to);
		if (!picked.length) return null;
		return {
			title: `${bookLabel} ${chapter.chapter},${verse}${to && to > verse ? `–${to}` : ''}`,
			sub: t.bible_this_chapter,
			verses: picked,
			more,
			goto: href(chapter.book.slug, chapter.chapter, verse)
		};
	}
	function noteOf(verse: number, number: number) {
		const v = chapter.verses.find((x) => x.verse === verse);
		const f = v && notesOf(v).find((x) => x.number === number);
		return f ? { title: `${bookLabel} ${chapter.chapter},${verse}`, sub: `${t.bible_note} ${number}`, text: f.text } : null;
	}

	/* ---------- bottom sheet (phones, and hidden-notes mode) ---------- */
	type SheetView =
		| { kind: 'notes'; verse: number; number: number }
		| { kind: 'ref'; reference: string }
		| { kind: 'verse'; verse: number; to?: number }
		| { kind: 'books' }
		| { kind: 'chapters' }
		| { kind: 'settings' }
		| { kind: 'father'; verse: number; author: string }
		| { kind: 'fathers'; verse: number }
		| { kind: 'authors' }
		| { kind: 'search'; query: string; hits: SearchHit[] };
	let sheetStack = $state<SheetView[]>([]);
	let sheetIn = $state(false);
	let sheetPassage = $state<Passage | null | 'loading'>(null);
	const sheetView = $derived(sheetStack[sheetStack.length - 1] ?? null);

	async function openSheet(view: SheetView) {
		sheetStack = [...sheetStack, view];
		if (view.kind === 'father') loadSheetCommentary(view.verse, view.author);
		if (view.kind === 'authors') loadAuthors();
		if (view.kind === 'ref') {
			sheetPassage = 'loading';
			sheetPassage = await fetchPassage(faithLang, view.reference);
		}
		await tick();
		sheetIn = true;
		if (view.kind === 'search') searchInput?.focus();
	}
	/** Swaps the top view in place (search results replacing the empty search). */
	function replaceSheet(view: SheetView) {
		sheetStack = [...sheetStack.slice(0, -1), view];
	}
	function openSearch() {
		if (sheetView?.kind === 'search') {
			searchInput?.focus();
			return;
		}
		openSheet({ kind: 'search', query: '', hits: [] });
	}
	function sheetBack() {
		sheetStack = sheetStack.slice(0, -1);
		if (sheetStack.length === 0) sheetIn = false;
	}
	function closeSheet() {
		sheetIn = false;
		setTimeout(() => (sheetStack = []), 200);
	}
	const sheetTitle = $derived.by(() => {
		const v = sheetView;
		if (!v) return '';
		if (v.kind === 'notes') return `${bookLabel} ${chapter.chapter},${v.verse}`;
		if (v.kind === 'verse') return `${bookLabel} ${chapter.chapter},${v.verse}${v.to && v.to > v.verse ? `–${v.to}` : ''}`;
		if (v.kind === 'ref') return sheetPassage && sheetPassage !== 'loading' ? sheetPassage.label : v.reference;
		if (v.kind === 'books') return t.bible_book;
		if (v.kind === 'chapters') return bookLabel;
		if (v.kind === 'settings') return t.bible_display;
		if (v.kind === 'father') return `${bookLabel} ${chapter.chapter},${v.verse}`;
		if (v.kind === 'fathers') return `${bookLabel} ${chapter.chapter},${v.verse}`;
		if (v.kind === 'authors') return t.bible_authors_pick;
		return v.query ? `«${v.query}»` : t.bible_search;
	});

	/* ---------- reference box ---------- */
	let query = $state('');
	let searching = $state(false);
	// Words are looked for in this book unless the reader widens the search
	// to the whole Bible; the choice lasts for the tab.
	const SCOPE_KEY = 'bible:searchScope';
	let searchScope = $state<'book' | 'bible'>('book');
	$effect(() => {
		try {
			if (sessionStorage.getItem(SCOPE_KEY) === 'bible') searchScope = 'bible';
		} catch {
			/* no storage */
		}
	});
	function setScope(scope: 'book' | 'bible') {
		searchScope = scope;
		try {
			sessionStorage.setItem(SCOPE_KEY, scope);
		} catch {
			/* no storage */
		}
		if (sheetView?.kind === 'search' && sheetView.query) void runSearch(sheetView.query);
	}
	/** The words, in this book or all of them; a reference goes there instead. */
	async function runSearch(q: string) {
		const ref = parseSearchQuery(q, chapter.book.slug);
		if (ref) {
			if (!availableBooks.includes(ref.slug)) {
				toast.info(`${bookName(ref.slug, lang)}: ${t.bible_not_available}`);
				return;
			}
			closeSheet();
			await goto(href(ref.slug, ref.chapter, ref.verse));
			return;
		}
		searching = true;
		try {
			const scope = searchScope === 'bible' ? '' : `book=${chapter.book.slug}&`;
			const res = await fetch(`/api/${faithLang}/bibel/suche?${scope}q=${encodeURIComponent(q)}`);
			const hits = res.ok ? ((await res.json()) as { hits: SearchHit[] }).hits : [];
			if (sheetView?.kind === 'search') replaceSheet({ kind: 'search', query: q, hits });
			else openSheet({ kind: 'search', query: q, hits });
		} finally {
			searching = false;
		}
	}
	function submitSearch(e: SubmitEvent) {
		e.preventDefault();
		const q = query.trim();
		if (q) void runSearch(q);
	}

	/* ---------- verse links ---------- */
	function copyVerseLink(verse: number) {
		const url = `${location.origin}${href(chapter.book.slug, chapter.chapter, verse)}`;
		history.replaceState(null, '', `#v${verse}`);
		highlightTarget();
		navigator.clipboard?.writeText(url).catch(() => {});
		toast.info(`${chapter.book.abbreviation} ${chapter.chapter},${verse} — ${t.bible_link_copied}`);
	}
	let targetVerse = $state<number | null>(null);
	function highlightTarget() {
		// "#anm-12" arrives from another chapter's footnote: land on the verse and open the note.
		// "#v16" is a verse; the bare "#16" of links shared before still counts.
		const note = location.hash.match(/^#anm-(\d+)$/);
		const m = note ? null : location.hash.match(/^#v?(\d+)$/);
		targetVerse = note ? (verseOfNote(Number(note[1])) ?? null) : m ? Number(m[1]) : null;
		if (targetVerse) {
			tick().then(() => {
				document.getElementById(`v${targetVerse}`)?.scrollIntoView({ block: 'center' });
				if (note && targetVerse) markerClick(targetVerse, Number(note[1]));
			});
		}
	}
	onMount(() => {
		highlightTarget();
		// A hash typed or pasted into the address bar of the open chapter.
		const onHash = () => highlightTarget();
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	});
	// Client-side arrivals: from the index search, a footnote of another
	// chapter, or a jump within the reader (same component, no hashchange).
	// This only has to place the hashes the browser cannot: "#anm-12" names
	// no element, and "#18" names none either (the verses are `v18`). A
	// plain "#v18" the browser already lands itself, centred by the
	// `scroll-margin-block` on `.v` — which is what makes it work without
	// script, and what keeps it in place afterwards, since SvelteKit closes
	// a deep-linked navigation with a `location.replace('#v18')` on a
	// timeout that would otherwise re-scroll past anything we did here.
	afterNavigate(() => {
		highlightTarget();
		trackChapter();
	});

	/* ---------- reading log (signed in) ---------- */
	// svelte-ignore state_referenced_locally
	let isRead = $state(reading?.read ?? false);
	// svelte-ignore state_referenced_locally
	let streak = $state(reading?.streak ?? null);
	// svelte-ignore state_referenced_locally
	let wordsToday = $state(reading?.plan?.wordsToday ?? 0);
	const thisKey = $derived(chapterKey({ slug: chapter.book.slug, ch: chapter.chapter }));
	const readerLang = $derived<ReaderLang>(effectiveTr === 'drb' ? 'en' : 'de');
	const thisWords = $derived(chapterWords(chapter.book.slug, chapter.chapter, readerLang));
	const planTarget = $derived(reading?.plan?.target ?? 0);
	const dayDone = $derived(planTarget > 0 && wordsToday >= planTarget);
	// The ring and the bar fill as the chapter is read, not only once it is
	// marked: the share of the text the reader has scrolled past counts as
	// that share of its words, until the chapter is read and the words are
	// the day's for real. It only ever grows within a chapter — scrolling
	// back up to re-read a verse does not un-read it.
	let scrollShare = $state(0);
	function trackScroll() {
		if (!textEl) return;
		const r = textEl.getBoundingClientRect();
		if (r.height <= 0) return;
		const share = Math.min(1, Math.max(0, (window.innerHeight - r.top) / r.height));
		if (share > scrollShare) scrollShare = share;
	}
	// A new chapter starts from nothing; afterNavigate above measures it once
	// the scroll is where the arrival left it. A jump within the chapter
	// (a footnote's "V. 12") is a navigation too, and keeps the share.
	let trackedKey = '';
	function trackChapter() {
		if (trackedKey !== thisKey) {
			trackedKey = thisKey;
			scrollShare = 0;
		}
		requestAnimationFrame(trackScroll);
	}
	const wordsShown = $derived(wordsToday + (!isRead && reading?.plan?.inPlan ? Math.round(scrollShare * thisWords) : 0));
	const minutesShown = $derived(Math.round(wordsShown / WPM[readerLang]));
	const minutesTarget = $derived(Math.round(planTarget / WPM[readerLang]));
	const dayShare = $derived(planTarget > 0 ? Math.min(1, wordsShown / planTarget) : 0);
	const planHref = $derived(resolve('/[faithLang=faithLang]/[bible=bibleLang]/plan', { faithLang, bible: bibleLang }));
	// Where this book's reading continues: its first unread chapter, kept
	// current as chapters are marked. Not shown for the chapter being read.
	// svelte-ignore state_referenced_locally
	let firstUnread = $state<number | null>(reading?.firstUnread ?? null);
	const continueAt = $derived(firstUnread !== null && firstUnread !== chapter.chapter ? firstUnread : null);
	// Past the day's goal the rail still offers the plan's next chapter, so
	// a reader with time left is not sent to the plan page to find it.
	const planNext = $derived(reading?.plan?.next ?? null);
	const planNextLabel = $derived(planNext ? (planNext.slug === chapter.book.slug ? `${t.bible_chapter} ${planNext.ch}` : `${bookName(planNext.slug, lang)} ${planNext.ch}`) : '');
	let marking = false;
	let streakBurst = $state(false);
	// Phones have no rail to watch the ring and the flame in, so the chapter
	// that completes the day's goal is celebrated full-screen for a moment:
	// the ring fills from where the day stood to full, the aura bursts if
	// the streak grew. Tap anywhere, or wait, and it goes.
	type Celebration = { from: number; to: number; streak: number | null; grew: boolean };
	let celebrate = $state<Celebration | null>(null);
	let celebrateRing = $state(0);
	let celebrateTimer: ReturnType<typeof setTimeout> | undefined;
	function showCelebration(c: Celebration) {
		clearTimeout(celebrateTimer);
		celebrate = c;
		celebrateRing = c.from;
		// Two frames on: the ring is painted at `from` first, then transitions to `to`.
		requestAnimationFrame(() => requestAnimationFrame(() => (celebrateRing = c.to)));
		celebrateTimer = setTimeout(() => (celebrate = null), 3600);
	}
	function closeCelebration() {
		clearTimeout(celebrateTimer);
		celebrate = null;
	}

	async function setRead(on: boolean, auto = false) {
		if (!reading || marking || on === isRead) return;
		marking = true;
		const day = localDateStr();
		try {
			const res = await fetch(`/api/${faithLang}/bibel/gelesen`, {
				method: on ? 'POST' : 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ key: thisKey, day, today: day })
			});
			if (!res.ok) return;
			const body = (await res.json()) as { streak: NonNullable<typeof streak>; firstUnread?: number | null };
			isRead = on;
			if (body.firstUnread !== undefined) firstUnread = body.firstUnread;
			const grew = on && body.streak.current > (streak?.current ?? 0);
			streak = body.streak;
			if (grew) {
				streakBurst = true;
				setTimeout(() => (streakBurst = false), 300);
			}
			const wordsBefore = wordsToday;
			const shownBefore = dayShare;
			if (reading.plan?.inPlan) wordsToday = Math.max(0, wordsToday + (on ? thisWords : -thisWords));
			if (on && !wide && planTarget > 0 && wordsBefore < planTarget && wordsToday >= planTarget) showCelebration({ from: shownBefore, to: 1, streak: body.streak.current, grew });
			if (on) toast.success(`${bookLabel} ${chapter.chapter} · ${t.bible_plan_read}`, auto ? { action: { label: t.bible_plan_undo, run: () => setRead(false) } } : undefined);
		} finally {
			marking = false;
		}
	}

	// The buttons are forms, so a reader without script posts to the page's
	// own action (see the chapter route) and comes back with the state
	// re-read; with script the submit is taken over by setRead.
	const readAction = $derived(isRead ? '?/unread' : '?/read');
	function onReadSubmit(e: SubmitEvent) {
		e.preventDefault();
		setRead(!isRead);
	}

	// Auto-read: the end of the chapter was scrolled into view and the page
	// was visible for at least four tenths of the chapter's reading time.
	let endSentinel = $state<HTMLElement>();
	let reachedEnd = $state(false);
	let visibleSeconds = $state(0);
	$effect(() => {
		if (!reading || !endSentinel || isRead) return;
		const io = new IntersectionObserver((entries) => {
			if (entries.some((e) => e.isIntersecting)) reachedEnd = true;
		});
		io.observe(endSentinel);
		const tick = setInterval(() => {
			if (document.visibilityState === 'visible') visibleSeconds += 1;
		}, 1000);
		return () => {
			io.disconnect();
			clearInterval(tick);
		};
	});
	$effect(() => {
		if (!reading || isRead || !reachedEnd) return;
		const need = 0.4 * (thisWords / WPM[readerLang]) * 60;
		if (visibleSeconds >= need) setRead(true, true);
	});

	/* ---------- the Church Fathers ---------- */
	type FatherLite = Pick<Father, 'name' | 'saint' | 'portrait'>;
	const fatherLite = (id: string, name: string): FatherLite => fatherById(id) ?? { name: { en: name, de: name }, saint: false };
	const selected = $derived(new Set(authors));
	const showsAuthor = (group: string, id: string, major: boolean) => authorShown(authors, group, id, major, minor);
	const preset = $derived(selected.has(AUTHORS_ALL) ? 'all' : selected.has(AUTHORS_FATHERS) ? 'fathers' : authors.length === DEFAULT_AUTHORS.length && DEFAULT_AUTHORS.every((a) => selected.has(a)) ? 'min' : 'custom');
	function setPreset(p: 'min' | 'fathers' | 'all') {
		authors = p === 'min' ? [...DEFAULT_AUTHORS] : p === 'fathers' ? [AUTHORS_FATHERS] : [AUTHORS_ALL];
	}
	function toggleAuthor(id: string, group: string) {
		if (selected.has(AUTHORS_ALL) || selected.has(AUTHORS_FATHERS)) {
			// Leaving a preset: start from what the preset showed, minus this one.
			const base = authorList.filter((a) => showsAuthor(a.group, a.id, a.major) && a.id !== id).map((a) => a.id);
			authors = base;
			return;
		}
		authors = selected.has(id) ? authors.filter((a) => a !== id) : [...authors, id];
		void group;
	}
	// The picker's list of every commentator, fetched once when it opens.
	type AuthorInfo = { id: string; name: { en: string; de: string }; saint: boolean; died: number | null; group: string; major: boolean; hasPortrait: boolean; n: number };
	let authorList = $state<AuthorInfo[]>([]);
	let authorQuery = $state('');
	async function loadAuthors() {
		if (authorList.length) return;
		try {
			const res = await fetch(`/api/${faithLang}/bibel/kommentar/autoren`);
			if (res.ok) authorList = ((await res.json()) as { authors: AuthorInfo[] }).authors;
		} catch {
			// the picker stays empty
		}
	}
	const authorMatches = $derived.by(() => {
		const q = authorQuery.trim().toLowerCase();
		return authorList.filter((a) => !q || a.name.en.toLowerCase().includes(q) || a.name.de.toLowerCase().includes(q));
	});
	function authorsFor(verse: number) {
		if (!fathers || !commentary) return [];
		// The href is the disc's destination without script: the author's page on the chapter, at this verse.
		return (commentary.verses[verse] ?? []).filter((a) => showsAuthor(a.group, a.id, a.major)).map((a) => ({ id: a.id, n: a.n, lang: a.lang, father: fatherLite(a.id, a.name), href: `${commentaryHref(a.id)}#v${verse}` }));
	}
	// The chapter's own commentators; prefaces to the book live on the book's page.
	const chapterAuthors = $derived.by(() => {
		if (!fathers || !commentary) return [];
		const byId = new Map<string, ChapterAuthor>();
		for (const a of commentary.chapter) if (!byId.has(a.id) && showsAuthor(a.group, a.id, a.major)) byId.set(a.id, a);
		return [...byId.values()];
	});
	const commentaryHref = (author: string) =>
		resolve('/[faithLang=faithLang]/[bible=bibleLang]/[book]/[chapter]/kommentar/[author]', { faithLang, bible: bibleLang, book: chapter.book.slug, chapter: String(chapter.chapter), author });
	const bioHref = (author: string) => resolve('/[faithLang=faithLang]/[bible=bibleLang]/patres/[author]', { faithLang, bible: bibleLang, author });
	const commentaryApi = (verse: number, author: string) => `/api/${faithLang}/bibel/kommentar?book=${chapter.book.slug}&chapter=${chapter.chapter}&verse=${verse}&author=${author}&langs=${langs.join(',')}`;
	// The commentary languages: at least one stays on. The server filters
	// by the cookie, so a change re-runs the page's load for fresh discs.
	function toggleLang(l: CommentaryLang) {
		if (langs.includes(l)) {
			if (langs.length > 1) langs = langs.filter((x) => x !== l);
		} else langs = COMMENTARY_LANGS.filter((x) => x === l || langs.includes(x));
	}
	let langsSeen = initial.langs.join();
	$effect(() => {
		const now = langs.join();
		if (now === langsSeen) return;
		langsSeen = now;
		void refreshAll();
	});
	function openFather(verse: number, author: string, el: HTMLElement) {
		// The page always exists for a disc's author: it carries his excerpts on the verses, the chapter text above them when he has it.
		peeks?.openCommentary({ anchor: el, title: `${bookLabel} ${chapter.chapter},${verse}`, verse, author, url: commentaryApi(verse, author), more: commentaryHref(author) });
	}
	function openFathers(verse: number, el: HTMLElement) {
		peeks?.openAuthors({
			anchor: el,
			title: `${bookLabel} ${chapter.chapter},${verse}`,
			verse,
			items: authorsFor(verse).map((a) => ({ id: a.id, name: a.father.name, saint: !!a.father.saint, hasPortrait: !!a.father.portrait, n: a.n, open: (anchor: HTMLElement) => openFather(verse, a.id, anchor) }))
		});
	}
	// The phone sheet fetches the same endpoint as the peek.
	type SheetCommentary = { author: { id: string; name: { en: string; de: string }; saint: boolean; died: number | null; portrait: unknown }; entries: { verse: number; verseEnd: number | null; work: string | null; title: string | null; lang: string; text: string }[] };
	let sheetCommentary = $state<SheetCommentary | null | 'loading'>(null);
	async function loadSheetCommentary(verse: number, author: string) {
		sheetCommentary = 'loading';
		try {
			const res = await fetch(commentaryApi(verse, author));
			sheetCommentary = res.ok ? ((await res.json()) as SheetCommentary) : null;
		} catch {
			sheetCommentary = null;
		}
	}

	/** Two columns need the Latin: parallel on pulls Latin on, Latin off pulls parallel off. */
	function toggleParallel() {
		parallel = !parallel;
		if (parallel) latin = true;
	}
	function toggleLatin() {
		latin = !latin;
		if (!latin) parallel = false;
	}

	/* ---------- keyboard ---------- */
	let searchInput = $state<HTMLInputElement>();
	function onKey(e: KeyboardEvent) {
		if ((e.target as HTMLElement).matches('input, textarea')) return;
		if (e.key === 'Escape') {
			if (celebrate) closeCelebration();
			peeks?.closeAll();
			closeSheet();
			menuOpen = false;
			return;
		}
		if (e.key === 'ArrowLeft' && prevHref) goto(prevHref);
		if (e.key === 'ArrowRight' && nextHref) goto(nextHref);
		if (e.key === '/') {
			e.preventDefault();
			openSearch();
		}
		if (e.key === 'n') notesMode = notesMode === 'margin' ? 'inline' : notesMode === 'inline' ? 'hidden' : 'margin';
		if (e.key === 'l') toggleLatin();
		if (e.key === 'p') toggleParallel();
		if (e.key === 'k') fathers = !fathers;
	}

	let menuOpen = $state(false);

	/* ---------- bottom dock (narrow screens) ---------- */
	// Slides away while reading down, comes back on the first scroll up.
	let dockHidden = $state(false);
	let lastY = 0;
	function onScroll() {
		trackScroll();
		if (wide) return;
		const y = window.scrollY;
		const dy = y - lastY;
		if (Math.abs(dy) < 8) return;
		dockHidden = dy > 0 && y > 80;
		lastY = y;
	}

	const textSize = $derived(SIZES[sizeIdx]);
	const otBooks = CANON_BY_TESTAMENT.ot;
	const ntBooks = CANON_BY_TESTAMENT.nt;
	const oneChapterOfTotal = $derived(`${t.bible_chapter} ${chapter.chapter} / ${chapter.book.chapters}`);
</script>

<!-- The display preferences as a form, for a reader without script: a
     <details> in the rail on wide screens, and on phones a sheet behind the
     dock's "Aa" — a checkbox the button is the label of, so it opens in CSS
     — shown only where the script-driven controls cannot work. A hidden `0`
     before each checkbox says "off" when the box is left unticked. The
     rail's copy leaves out what the links above it already set — the
     translation, the Latin, the Fathers, the size; a parameter the form does
     not send leaves that preference as it was. -->
{#snippet prefsForm(full: boolean)}
		<form method="get" class="prefs-form">
			{#if full}
				<div class="row">
					<span>{t.bible_translation}</span>
					<div class="seg">
						{#each translations as [value, label, available] (value)}
							<label><input type="radio" name="tr" {value} checked={effectiveTr === value} disabled={!available} /><span>{label}</span></label>
						{/each}
					</div>
				</div>
				<div class="row">
					<span>{t.bible_latin}</span>
					<div class="pills">
						<input type="hidden" name="latin" value="0" disabled={latinOff} />
						<label class="tool" title={t.bible_latin_title}><input type="checkbox" name="latin" value="1" checked={showLatinLine} disabled={latinOff} /><AlignLeft size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_latin}</span></label>
						<input type="hidden" name="parallel" value="0" disabled={latinOff} />
						<label class="tool" title={t.bible_parallel_title}><input type="checkbox" name="parallel" value="1" checked={showParallel} disabled={latinOff} /><Columns2 size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_parallel}</span></label>
					</div>
				</div>
			{/if}
			<div class="row">
				<span>{t.bible_ccc}</span>
				<div class="pills">
					<input type="hidden" name="ccc" value="0" />
					<label class="tool" title={t.bible_ccc_title}><input type="checkbox" name="ccc" value="1" checked={cited} /><BookMarked size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_ccc}</span></label>
				</div>
			</div>
			<div class="row">
				<span>{t.bible_notes}</span>
				<div class="seg">
					{#if full}
						<!-- A phone has no margin: the notes stand under the verse or not at all.
						     Sending "margin" back keeps a wide screen's choice as it was. -->
						<label><input type="radio" name="notes" value={notesMode === 'margin' ? 'margin' : 'inline'} checked={notesMode !== 'hidden'} /><span>{t.bible_notes_inline_short}</span></label>
					{:else}
						<label><input type="radio" name="notes" value="margin" checked={notesMode === 'margin'} /><span>{t.bible_notes_margin}</span></label>
						<label><input type="radio" name="notes" value="inline" checked={notesMode === 'inline'} /><span>{t.bible_notes_inline}</span></label>
					{/if}
					<label><input type="radio" name="notes" value="hidden" checked={notesMode === 'hidden'} /><span>{t.bible_notes_hidden}</span></label>
				</div>
			</div>
			{#if full}
				<div class="row">
					<span>{t.bible_size}</span>
					<div class="sizes">
						{#each SIZES as size, i (size)}
							<label style="font-size: {size}"><input type="radio" name="size" value={i} checked={sizeIdx === i} />A</label>
						{/each}
					</div>
				</div>
			{/if}
			<div class="row">
				<span>{full ? t.bible_fathers : t.bible_authors_pick}</span>
				{#if full}
					<input type="hidden" name="fathers" value="0" />
					<label class="tool" title={t.bible_fathers_title}><input type="checkbox" name="fathers" value="1" checked={fathers} /><Users size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_fathers_title}</span></label>
				{/if}
				<div class="seg">
					<label><input type="radio" name="authors" value="min" checked={preset === 'min'} /><span>{t.bible_authors_preset_min}</span></label>
					<label><input type="radio" name="authors" value="fathers" checked={preset === 'fathers'} /><span>{t.bible_authors_preset_fathers}</span></label>
					<label><input type="radio" name="authors" value="all" checked={preset === 'all'} /><span>{t.bible_authors_preset_all}</span></label>
				</div>
				<input type="hidden" name="minor" value="0" />
				<label class="tool"><input type="checkbox" name="minor" value="1" checked={minor} /><span>{t.bible_authors_minor}</span></label>
			</div>
			<div class="row">
				<span>{t.bible_commentary_langs}</span>
				<div class="seg">
					{#each COMMENTARY_LANGS as l (l)}
						<label><input type="checkbox" name="langs" value={l} checked={langs.includes(l)} /><span>{t[`lang_name_${l}`]}</span></label>
					{/each}
				</div>
			</div>
			{#if reading?.plan && planTarget > 0}
				<div class="row">
					<span>{t.bible_plan_today}</span>
					<input type="hidden" name="bar" value="0" />
					<label class="tool"><input type="checkbox" name="bar" value="1" checked={bar} /><span>{t.bible_plan_bar}</span></label>
				</div>
			{/if}
			<button type="submit" class="apply">{t.bible_apply}</button>
		</form>
{/snippet}

<svelte:window onkeydown={onKey} onscroll={onScroll} onresize={trackScroll} />

<div
	bind:this={readerEl}
	class="reader"
	class:parallel={showParallel}
	class:margin-notes={marginNotes}
	class:inline-notes={notesMode === 'inline' && notesAvailable}
	class:no-markers={notesMode === 'hidden' || !notesAvailable}
	style="--text-size: {textSize}"
>
	<!-- Phones without script: the dock's "Aa" is this box's label, the sheet below follows it. -->
	<input type="checkbox" id="prefs-toggle" class="prefs-toggle" aria-hidden="true" tabindex="-1" />
	<div class="page">
		<!-- Wide screens: a running head in the left margin, outside the measure. -->
		<aside class="rail" aria-label={t.bible_chapter}>
			<a class="book" href={bookHref} onclick={(e) => { e.preventDefault(); openSheet({ kind: 'books' }); }} aria-haspopup="dialog">{bookLabel}</a>
			<div class="stepper" aria-label={t.bible_chapter}>
				{#if prevHref}
					<a href={prevHref} aria-label={chapter.chapter > 1 ? t.bible_prev_chapter : t.bible_book_intro}><ChevronLeft size={16} strokeWidth={2.2} /></a>
				{:else}
					<span class="dead"><ChevronLeft size={16} strokeWidth={2.2} /></span>
				{/if}
				<a class="ch" href={bookHref} onclick={(e) => { e.preventDefault(); openSheet({ kind: 'chapters' }); }} aria-haspopup="dialog" title={oneChapterOfTotal}>{chapter.chapter}</a>
				{#if nextHref}
					<a href={nextHref} aria-label={nextBook ? `${t.bible_next_book}: ${nextBookLabel}` : t.bible_next_chapter}><ChevronRight size={16} strokeWidth={2.2} /></a>
				{:else}
					<span class="dead"><ChevronRight size={16} strokeWidth={2.2} /></span>
				{/if}
			</div>

			<div class="seg" role="group" aria-label={t.bible_translation}>
				{#each translations as [value, label, available] (value)}
					{#if available}
						<a href={prefHref('tr', value)} class:on={effectiveTr === value} aria-current={effectiveTr === value ? 'true' : undefined} onclick={(e) => { e.preventDefault(); tr = value; }}>{label}</a>
					{:else}
						<button disabled>{label}</button>
					{/if}
				{/each}
			</div>

			<!-- The rail's controls are links so they work without script, and each
			     carries the preference it would set — "?fathers=0" when the Fathers
			     are on. The body asks for preloading on hover, which would run the
			     server's load for that address and write the cookie: hovering a
			     control you have just switched would quietly switch it back. These
			     are settings, not destinations; they are never preloaded. -->
			<div class="tools" data-sveltekit-preload-data="false">
				<svelte:element this={latinOff ? 'button' : 'a'} role={latinOff ? 'button' : 'link'} class="tool" class:on={showLatinLine} aria-current={showLatinLine ? 'true' : undefined} disabled={latinOff || undefined} href={latinOff ? undefined : prefHref('latin', !latin)} onclick={(e: Event) => { e.preventDefault(); toggleLatin(); }} title={t.bible_latin_title}>
					<AlignLeft size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_latin}</span>
				</svelte:element>
				<svelte:element this={latinOff ? 'button' : 'a'} role={latinOff ? 'button' : 'link'} class="tool" class:on={showParallel} aria-current={showParallel ? 'true' : undefined} disabled={latinOff || undefined} href={latinOff ? undefined : prefHref('parallel', !parallel)} onclick={(e: Event) => { e.preventDefault(); toggleParallel(); }} title={t.bible_parallel_title}>
					<Columns2 size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_parallel}</span>
				</svelte:element>
				<div class="split">
					<a class="tool" class:on={fathers} aria-current={fathers ? 'true' : undefined} href={prefHref('fathers', !fathers)} onclick={(e) => { e.preventDefault(); fathers = !fathers; }} title={t.bible_fathers_title}>
						<Users size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_fathers}</span>
					</a>
					<button class="tool pick" disabled={!fathers} onclick={() => openSheet({ kind: 'authors' })} title={t.bible_authors_pick} aria-label={t.bible_authors_pick}>
						<ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
					</button>
				</div>
				<a class="tool" class:on={cited} aria-current={cited ? 'true' : undefined} href={prefHref('ccc', !cited)} onclick={(e) => { e.preventDefault(); cited = !cited; }} title={t.bible_ccc_title}>
					<BookMarked size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_ccc}</span>
				</a>
				<div class="menu" class:open={menuOpen}>
					<button class="tool" aria-haspopup="menu" aria-expanded={menuOpen} onclick={(e) => { e.stopPropagation(); menuOpen = !menuOpen; }} title={t.bible_display}>
						<SlidersHorizontal size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_notes}</span>
					</button>
					{#if menuOpen}
						<div class="pop" role="menu">
							<button role="menuitemradio" aria-checked={notesMode === 'margin'} onclick={() => { notesMode = 'margin'; menuOpen = false; }}>{t.bible_notes_margin}</button>
							<button role="menuitemradio" aria-checked={notesMode === 'inline'} onclick={() => { notesMode = 'inline'; menuOpen = false; }}>{t.bible_notes_inline}</button>
							<button role="menuitemradio" aria-checked={notesMode === 'hidden'} onclick={() => { notesMode = 'hidden'; menuOpen = false; }}>{t.bible_notes_hidden}</button>
							<div class="pop-sep"></div>
							<button role="menuitem" disabled={!fathers} onclick={() => { menuOpen = false; openSheet({ kind: 'authors' }); }}>{t.bible_authors_pick}…</button>
						</div>
					{/if}
				</div>
				<div class="sizes" role="group" aria-label={t.bible_display}>
					<svelte:element this={sizeIdx === 0 ? 'button' : 'a'} role={sizeIdx === 0 ? 'button' : 'link'} disabled={sizeIdx === 0 || undefined} href={sizeIdx === 0 ? undefined : prefHref('size', sizeIdx - 1)} onclick={(e: Event) => { e.preventDefault(); sizeIdx = Math.max(0, sizeIdx - 1); }} title={t.bible_smaller}>A−</svelte:element>
					<svelte:element this={sizeIdx === SIZES.length - 1 ? 'button' : 'a'} role={sizeIdx === SIZES.length - 1 ? 'button' : 'link'} disabled={sizeIdx === SIZES.length - 1 || undefined} href={sizeIdx === SIZES.length - 1 ? undefined : prefHref('size', sizeIdx + 1)} onclick={(e: Event) => { e.preventDefault(); sizeIdx = Math.min(SIZES.length - 1, sizeIdx + 1); }} title={t.bible_larger}>A+</svelte:element>
				</div>
				<button class="tool find" onclick={openSearch} title={t.bible_search}>
					<Search size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_keys_search}</span><kbd aria-hidden="true">/</kbd>
				</button>
			</div>

			<details class="prefs">
				<summary>{t.bible_display}</summary>
				{@render prefsForm(false)}
			</details>

			{#if reading}
				<div class="log" aria-label={t.bible_plan}>
					{#if reading.plan && planTarget > 0}
						<div class="ring-row">
							<svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
								<circle cx="18" cy="18" r="15.5" />
								<circle cx="18" cy="18" r="15.5" class="fill" style="stroke-dasharray: {dayShare * 97.4} 97.4" />
							</svg>
							<span class="ring-text">{t.bible_plan_today}<br /><b>{minutesShown} / {minutesTarget} {t.bible_plan_min}</b></span>
						</div>
					{/if}
					<form class="read-form" method="post" action={readAction} onsubmit={onReadSubmit}>
						<button class="tool read" aria-pressed={isRead}>
							<Check size={15} strokeWidth={2.4} aria-hidden="true" /><span>{isRead ? t.bible_plan_read : t.bible_plan_mark}</span>
						</button>
					</form>
					{#if streak && (streak.current > 0 || streakBurst)}
						<div class="streak-row" title={t.bible_plan_streak}>
							<StreakAura value={streak.current} burst={streakBurst} />
							<span class="streak-line">{streak.current === 1 ? t.day_singular : t.day_plural}</span>
						</div>
					{/if}
					{#if continueAt}
						<a class="next-plan" href={href(chapter.book.slug, continueAt)}>{t.bible_continue}: {t.bible_chapter} {continueAt}</a>
					{:else if !reading.plan}
						<a class="next-plan" href={planHref}>{t.bible_plan_begin_link}</a>
					{:else if dayDone}
						<a class="next-plan done" href={planHref}>{t.bible_plan_day_done}</a>
						{#if planNext}
							<a class="next-plan" href={href(planNext.slug, planNext.ch)}>{t.bible_continue}: {planNextLabel}</a>
						{/if}
					{:else}
						<a class="next-plan" href={planHref}>{t.bible_plan_open}</a>
					{/if}
				</div>
			{/if}
		</aside>

		<article class="text" bind:this={textEl} lang={primaryLang}>
			<header class="chapter-head">
				<div class="title">
					<p class="kicker">{bookLabel} · {trLabel}</p>
					<h1>{heading} <span class="num">{chapter.chapter}</span></h1>
				</div>
				{#if continueAt}
					<a class="continue" href={href(chapter.book.slug, continueAt)}>{t.bible_continue}: {t.bible_chapter} {continueAt} ›</a>
				{/if}
				{#if chapterAuthors.length}
					<nav class="commentaries" aria-label={t.bible_commentaries}>
						<span class="label">{t.bible_commentaries}</span>
						{#each chapterAuthors as a (a.id)}
							{@const fa = fatherLite(a.id, a.name)}
							<a class="disc" href={commentaryHref(a.id)} title="{fatherLabel(fa, lang)}{a.work ? ` · ${a.work}` : ''}" aria-label="{t.bible_commentary_by} {fatherLabel(fa, lang)}">
								<FatherAvatar id={a.id} name={fa.name.en} hasPortrait={!!fa.portrait} size={36} />
								<span class="tip" aria-hidden="true">{fatherLabel(fa, lang)}</span>
							</a>
						{/each}
					</nav>
				{/if}
			</header>

			{#if activeIntro}
				<section class="intro" aria-label={t.bible_intro}>
					<p class="label">{t.bible_intro}</p>
					<p lang={notesLang}><NoteText text={activeIntro} onref={onRef} onverse={onVerseRef} onnote={onNoteRef} {refHref} {verseHref} {noteHref} /></p>
				</section>
			{/if}

			{#each chapter.verses as v (v.verse)}
				<div class="v" id="v{v.verse}" style="anchor-name: --v{v.verse}" class:target={targetVerse === v.verse} class:lit={litNote?.v === v.verse}>
					<button class="n" onclick={() => copyVerseLink(v.verse)} title={t.bible_copy_link}>{v.verse}</button>
					<div class="cols">
						<div class="primary">
							{#if effectiveTr === 'allioli'}
								{#if v.german}
									<VerseText text={v.german} verse={v.verse} lang="de" onmarker={markerClick} onmarkerhover={markerHover} onref={onRef} {refHref} />
								{:else}
									<!-- Only the Douay-Rheims has this verse (the Greek Esther, say). -->
									<VerseText text={v.english ?? ''} verse={v.verse} lang="en" markers={false} onref={onRef} {refHref} />
								{/if}
							{:else if effectiveTr === 'vulgata'}
								<VerseText text={v.latin ?? ''} verse={v.verse} lang="la" markers={false} />
							{:else}
								<VerseText text={v.english ?? ''} verse={v.verse} lang="en" onmarker={markerClick} onmarkerhover={markerHover} onref={onRef} {refHref} />
							{/if}
							{#if showLatinLine && !showParallel && v.latin}
								<span class="la" lang="la">{v.latin}</span>
							{/if}
						</div>
						{#if showParallel && v.latin}
							<div class="secondary" lang="la">{v.latin}</div>
						{/if}
					</div>
					{#if cited && ccc[v.verse]?.length}
						<!-- Where the Catechism quotes this verse. The peek is the same
						     one a citation opens anywhere else; the link goes to the reader. -->
						<div class="cited">
							<span class="cited-label">{cccLabelFor}</span>
							{#each ccc[v.verse] as n (n)}<a class="cref" data-ccc={n} href={cccPath(lang, n)}>{n}</a>{/each}
						</div>
					{/if}
					{#if fathers && authorsFor(v.verse).length}
						<div class="fathers"><FatherRow authors={authorsFor(v.verse)} {lang} moreLabel={t.bible_more_authors} onopen={(id, el) => openFather(v.verse, id, el)} onmore={(el) => openFathers(v.verse, el)} /></div>
					{/if}
					{#if notesAvailable && notesOf(v).length > 0}
						<div class="inline" lang={notesLang}>
							<ol>
								{#each notesOf(v) as f, i (i)}
									<li id="in-{v.verse}-{f.number}" class:on={litNote?.v === v.verse && litNote?.n === f.number}>
										<span class="nn">{f.number}</span><NoteText text={f.text} onref={onRef} onverse={onVerseRef} onnote={onNoteRef} {refHref} {verseHref} {noteHref} />
									</li>
								{/each}
							</ol>
						</div>
					{/if}
				</div>
			{/each}

			<div class="end-sentinel" bind:this={endSentinel} aria-hidden="true"></div>
			{#if reading}
				<form class="read-form read-row" method="post" action={readAction} onsubmit={onReadSubmit}>
					<button class="tool read" aria-pressed={isRead}>
						<Check size={15} strokeWidth={2.4} aria-hidden="true" /><span>{isRead ? t.bible_plan_read : t.bible_plan_mark}</span>
					</button>
				</form>
			{/if}
			<nav class="chapter-nav" aria-label={t.bible_chapter}>
				{#if chapter.chapter > 1}
					<a href={prevHref} class="prev">‹ {bookLabel} {chapter.chapter - 1}<small>{t.bible_prev_chapter}</small></a>
				{:else}
					<a href={bookHref} class="prev">‹ {bookLabel}<small>{t.bible_book_intro}</small></a>
				{/if}
				{#if nextBook}
					<a href={nextHref} class="next">{nextBookLabel} ›<small>{t.bible_next_book}</small></a>
				{:else if nextHref}
					<a href={nextHref} class="next">{bookLabel} {chapter.chapter + 1} ›<small>{t.bible_next_chapter}</small></a>
				{/if}
			</nav>
		</article>

		<aside class="notes" bind:this={notesEl} aria-label={t.bible_notes} lang={notesLang}>
			{#if notesAvailable}
				<div class="ngs" style="position-anchor: --v{notedVerses[0]?.verse ?? 1}">
				{#each notedVerses as v (v.verse)}
					<div class="ng" data-v={v.verse}>
						<ol>
							{#each notesOf(v) as f, i (i)}
								<li id="n-{v.verse}-{f.number}" class:on={litNote?.v === v.verse && litNote?.n === f.number}>
									<span class="nn">{f.number}</span><NoteText text={f.text} onref={onRef} onverse={onVerseRef} onnote={onNoteRef} {refHref} {verseHref} {noteHref} />
								</li>
							{/each}
						</ol>
					</div>
				{/each}
				</div>
			{:else}
				<p class="notes-empty">{t.bible_notes_belong}</p>
			{/if}
		</aside>
	</div>

	<!-- Narrow screens: one floating pill at the bottom, thumbs' reach. -->
	<label class="nojs-scrim" for="prefs-toggle" aria-hidden="true"></label>
	<section class="prefs nojs-sheet" aria-label={t.bible_display}>
		<header>
			<strong>{t.bible_display}</strong>
			<label class="close" for="prefs-toggle" aria-label={t.bible_close}><X size={18} strokeWidth={2} /></label>
		</header>
		<div class="body">{@render prefsForm(true)}</div>
	</section>

	<nav class="dock" class:away={dockHidden || sheetIn} aria-label={t.bible_chapter}>
		{#if prevHref}
			<a href={prevHref} class="step" aria-label={t.bible_prev_chapter}><ChevronLeft size={20} strokeWidth={2.2} /></a>
		{:else}
			<span class="step dead"><ChevronLeft size={20} strokeWidth={2.2} /></span>
		{/if}
		<a class="where" href={bookHref} onclick={(e) => { e.preventDefault(); openSheet({ kind: 'books' }); }} aria-haspopup="dialog">{bookLabel} {chapter.chapter}</a>
		{#if nextHref}
			<a href={nextHref} class="step" aria-label={nextBook ? `${t.bible_next_book}: ${nextBookLabel}` : t.bible_next_chapter}><ChevronRight size={20} strokeWidth={2.2} /></a>
		{:else}
			<span class="step dead"><ChevronRight size={20} strokeWidth={2.2} /></span>
		{/if}
		<span class="sep" aria-hidden="true"></span>
		<!-- A label, so it opens the CSS sheet without script; with script the click is prevented and the real sheet opens, which is what the role says. -->
		<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
		<label class="aa" for="prefs-toggle" role="button" tabindex="0" onclick={(e) => { e.preventDefault(); openSheet({ kind: 'settings' }); }} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet({ kind: 'settings' }); } }} aria-haspopup="dialog" aria-label={t.bible_display}>Aa</label>
		<button class="find" onclick={openSearch} aria-haspopup="dialog" aria-label={t.bible_search}><Search size={18} strokeWidth={2} /></button>
		{#if reading}
			<form class="read-form" method="post" action={readAction} onsubmit={onReadSubmit}>
				<button class="mark" aria-pressed={isRead} aria-label={isRead ? t.bible_plan_unmark : t.bible_plan_mark}><Check size={18} strokeWidth={2.4} /></button>
			</form>
		{/if}
	</nav>

	<!-- Phones: today's goal as a bar along the bottom edge, the rail's ring
	     stood on its side; and the chapter-read celebration. -->
	{#if reading?.plan && planTarget > 0 && bar}
		<div class="daybar" class:done={dayDone} role="progressbar" aria-label={t.bible_plan_today} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(100 * dayShare)}>
			<span class="fill" style="width: {100 * dayShare}%"></span>
		</div>
	{/if}
	{#if celebrate}
		<div class="celebrate" transition:fade={{ duration: 220 }}>
			<!-- Covers the overlay so a click anywhere dismisses it; Escape does too. -->
			<button type="button" class="celebrate-dismiss" aria-label={t.bible_close} onclick={closeCelebration}></button>
			<div class="celebrate-body" role="status" aria-live="polite">
				{#if planTarget > 0}
					<div class="big-ring">
						<svg viewBox="0 0 36 36" aria-hidden="true">
							<circle cx="18" cy="18" r="15.5" />
							<circle cx="18" cy="18" r="15.5" class="fill" class:done={celebrateRing >= 1} style="stroke-dasharray: {celebrateRing * 97.4} 97.4" />
						</svg>
						<span class="big-ring-text"><b>{minutesShown}</b> / {minutesTarget} {t.bible_plan_min}</span>
					</div>
				{/if}
				<p class="celebrate-title">{t.bible_plan_day_done}</p>
				<p class="celebrate-sub">{bookLabel} {chapter.chapter} · {t.bible_plan_read}</p>
				{#if celebrate.streak !== null && celebrate.streak > 0}
					<div class="celebrate-streak">
						<StreakAura value={celebrate.streak} burst={celebrate.grew} />
						<span class="streak-line">{celebrate.streak === 1 ? t.day_singular : t.day_plural}{#if celebrate.grew} · {t.bible_plan_streak_grew}{/if}</span>
					</div>
				{/if}
			</div>
		</div>
	{/if}

	<ReferencePeeks
		bind:this={peeks}
		{lang}
		{faithLang}
		{bibleLang}
		root={readerEl}
		source={passageSource}
		{verseOf}
		noteOf={marginNotes ? noteOf : undefined}
		onnote={onNoteRef}
		{notesLang}
		onNarrow={(view) => openSheet(view)}
	/>

	{#if sheetView}
		<button class="scrim" class:in={sheetIn} onclick={closeSheet} aria-label={t.bible_close} tabindex="-1"></button>
		<div class="sheet" class:in={sheetIn} role="dialog" aria-modal="true" aria-label={sheetTitle}>
			<div class="grab"></div>
			<header>
				{#if sheetStack.length > 1}
					<button class="back" onclick={sheetBack}>‹ {t.bible_back}</button>
				{/if}
				<strong>{sheetTitle}</strong>
				{#if sheetView.kind === 'notes'}<span>{t.bible_notes}</span>{/if}
				{#if sheetView.kind === 'search' && sheetView.query}<span>{sheetView.hits.length} {t.bible_hits}</span>{/if}
				<button class="close" onclick={closeSheet} aria-label={t.bible_close}><X size={18} strokeWidth={2} /></button>
			</header>
			<div class="body">
				{#if sheetView.kind === 'notes'}
					{@const v = chapter.verses.find((x) => x.verse === sheetView.verse)}
					<ol>
						{#each v ? notesOf(v) : [] as f, i (i)}
							<li class:on={f.number === sheetView.number}><span class="nn">{f.number}</span><NoteText text={f.text} onref={(r) => openSheet({ kind: 'ref', reference: r })} onverse={(n, _el, to) => openSheet({ kind: 'verse', verse: n, to })} onnote={onNoteRef} /></li>
						{/each}
					</ol>
				{:else if sheetView.kind === 'father'}
					{#if sheetCommentary === 'loading'}
						<SlowSpinner label={t.loading} />
					{:else if !sheetCommentary}
						<p class="more">{t.bible_ref_missing}</p>
					{:else}
						{@const a = sheetCommentary.author}
						<a class="father-head" href={bioHref(a.id)} title={t.bible_bio_about} onclick={closeSheet}>
							<FatherAvatar id={a.id} name={a.name.en} hasPortrait={!!a.portrait} size={44} />
							<span><b>{fatherLabel(a, lang)}</b><br /><small>{a.died ? `${t.bible_died} ${a.died}` : ''}{sheetCommentary.entries[0]?.work ? ` · ${sheetCommentary.entries[0].work}` : ''}{sheetCommentary.entries[0] && sheetCommentary.entries[0].lang !== lang ? ` · ${sheetCommentary.entries[0].lang.toUpperCase()}` : ''}</small></span>
						</a>
						{#each sheetCommentary.entries as e, i (i)}
							{#if e.verseEnd && sheetCommentary.entries[i - 1]?.verseEnd !== e.verseEnd}<p class="range">V. {e.verse}–{e.verseEnd}</p>{/if}
							{#each e.text.split(/\n{2,}/) as para, j (j)}<p lang={e.lang}>{para}</p>{/each}
						{/each}
						<p><a class="jump" href={commentaryHref(sheetView.author)} onclick={closeSheet}>{t.bible_to_commentary} ›</a></p>
					{/if}
				{:else if sheetView.kind === 'authors'}
					<div class="picker">
						<div class="seg" role="group" aria-label={t.bible_authors_pick}>
							<button aria-pressed={preset === 'min'} onclick={() => setPreset('min')}>{t.bible_authors_preset_min}</button>
							<button aria-pressed={preset === 'fathers'} onclick={() => setPreset('fathers')}>{t.bible_authors_preset_fathers}</button>
							<button aria-pressed={preset === 'all'} onclick={() => setPreset('all')}>{t.bible_authors_preset_all}</button>
						</div>
						<div class="minor-row">
							<Toggle bind:checked={minor} label={t.bible_authors_minor} />
							<small class="hint">{t.bible_authors_minor_hint}</small>
						</div>
						<div class="langs-row">
							<span class="hint">{t.bible_commentary_langs}</span>
							<div class="seg" role="group" aria-label={t.bible_commentary_langs}>
								{#each COMMENTARY_LANGS as l (l)}
									<button aria-pressed={langs.includes(l)} onclick={() => toggleLang(l)}>{t[`lang_name_${l}`]}</button>
								{/each}
							</div>
						</div>
						<input class="picker-search" type="search" bind:value={authorQuery} placeholder={t.bible_authors_search} aria-label={t.bible_authors_search} />
						{#if authors.length === 0}<p class="hint">{t.bible_authors_none}</p>{/if}
						<ul class="author-list">
							{#each authorMatches as a (a.id)}
								{@const on = showsAuthor(a.group, a.id, a.major)}
								<li>
									<button aria-pressed={on} onclick={() => toggleAuthor(a.id, a.group)}>
										<FatherAvatar id={a.id} name={a.name.en} hasPortrait={a.hasPortrait} size={32} />
										<span class="pick-name">{fatherLabel(a, lang)}<small>{a.died ? `${t.bible_died} ${a.died} · ` : ''}{a.n} {t.bible_entries}</small></span>
										<span class="check" aria-hidden="true">{on ? '✓' : ''}</span>
									</button>
								</li>
							{/each}
						</ul>
					</div>
				{:else if sheetView.kind === 'fathers'}
					<ul class="author-list">
						{#each authorsFor(sheetView.verse) as a (a.id)}
							<li><button onclick={() => openSheet({ kind: 'father', verse: sheetView.verse, author: a.id })}><FatherAvatar id={a.id} name={a.father.name.en} hasPortrait={!!a.father.portrait} size={32} /><span>{fatherLabel(a.father, lang)}{#if a.lang !== lang} <small class="lang-tag">{a.lang.toUpperCase()}</small>{/if}</span>{#if a.n > 1}<small>{a.n}</small>{/if}</button></li>
						{/each}
					</ul>
				{:else if sheetView.kind === 'verse'}
					{@const range = versesOf(sheetView.verse, sheetView.to)}
					{#each range.picked as pv (pv.verse)}<p><span class="n">{pv.verse}</span>{pv.text}</p>{/each}
					{#if range.more}<p class="more">…</p>{/if}
					<p><a class="jump" href={href(chapter.book.slug, chapter.chapter, sheetView.verse)} onclick={closeSheet}>{t.bible_jump} ›</a></p>
				{:else if sheetView.kind === 'ref'}
					{#if sheetPassage === 'loading'}
						<SlowSpinner label={t.loading} />
					{:else if !sheetPassage}
						<p class="more">{t.bible_ref_missing}</p>
					{:else}
						{#each sheetPassage.verses as pv (pv.verse)}<p><span class="n">{pv.verse}</span>{pv.text}</p>{/each}
						{#if sheetPassage.more}<p class="more">…</p>{/if}
						{#if sheetPassage.slug}<p><a class="jump" href={href(sheetPassage.slug, sheetPassage.chapter, sheetPassage.verses[0]?.verse)} onclick={closeSheet}>{t.bible_jump} ›</a></p>{/if}
					{/if}
				{:else if sheetView.kind === 'books'}
					<h4 class="sheet-h">{bookLabel} · {t.bible_chapter}</h4>
					<div class="chapters">
						{#each Array.from({ length: chapter.book.chapters }, (_, i) => i + 1) as c (c)}
							<a href={href(chapter.book.slug, c)} class:cur={c === chapter.chapter} onclick={closeSheet}>{c}</a>
						{/each}
					</div>
					<div class="books">
						<h4>{t.bible_old_testament}</h4>
						{#each otBooks as slug (slug)}
							{#if availableBooks.includes(slug)}
								<a href={href(slug, 1)} class:cur={slug === chapter.book.slug} onclick={closeSheet}>{bookName(slug, lang)}</a>
							{:else}
								<span class="soon" title={t.bible_not_available}>{bookName(slug, lang)}</span>
							{/if}
						{/each}
						<h4>{t.bible_new_testament}</h4>
						{#each ntBooks as slug (slug)}
							{#if availableBooks.includes(slug)}
								<a href={href(slug, 1)} class:cur={slug === chapter.book.slug} onclick={closeSheet}>{bookName(slug, lang)}</a>
							{:else}
								<span class="soon" title={t.bible_not_available}>{bookName(slug, lang)}</span>
							{/if}
						{/each}
					</div>
				{:else if sheetView.kind === 'chapters'}
					<div class="chapters">
						{#each Array.from({ length: chapter.book.chapters }, (_, i) => i + 1) as c (c)}
							<a href={href(chapter.book.slug, c)} class:cur={c === chapter.chapter} onclick={closeSheet}>{c}</a>
						{/each}
					</div>
				{:else if sheetView.kind === 'settings'}
					<div class="settings">
						<div class="row">
							<span>{t.bible_translation}</span>
							<div class="seg" role="group" aria-label={t.bible_translation}>
								<button aria-pressed={effectiveTr === 'allioli'} onclick={() => (tr = 'allioli')}>Allioli</button>
								<button aria-pressed={effectiveTr === 'vulgata'} onclick={() => (tr = 'vulgata')} disabled={!chapter.has.latin}>Vulgata</button>
								<button aria-pressed={effectiveTr === 'drb'} onclick={() => (tr = 'drb')} disabled={!chapter.has.english}>Douay-Rheims</button>
							</div>
						</div>
						<div class="row">
							<span>{t.bible_latin}</span>
							<button class="tool" aria-pressed={showLatinLine} disabled={effectiveTr === 'vulgata' || !chapter.has.latin} onclick={toggleLatin}>
								<AlignLeft size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_latin_title}</span>
							</button>
						</div>
						<div class="row">
							<span>{t.bible_notes}</span>
							<div class="seg" role="group" aria-label={t.bible_notes}>
								<button aria-pressed={notesMode !== 'hidden'} onclick={() => { if (notesMode === 'hidden') notesMode = 'inline'; }}>{t.bible_notes_inline_short}</button>
								<button aria-pressed={notesMode === 'hidden'} onclick={() => (notesMode = 'hidden')}>{t.bible_notes_hidden}</button>
							</div>
						</div>
						<div class="row">
							<span>{t.bible_fathers}</span>
							<button class="tool" aria-pressed={fathers} onclick={() => (fathers = !fathers)}>
								<Users size={15} strokeWidth={2} aria-hidden="true" /><span>{t.bible_fathers_title}</span>
							</button>
						</div>
						<div class="row">
							<span>{t.bible_ccc}</span>
							<Toggle bind:checked={cited} label={t.bible_ccc_title} />
						</div>
						{#if reading?.plan && planTarget > 0}
							<div class="row">
								<span>{t.bible_plan_today}</span>
								<Toggle bind:checked={bar} label={t.bible_plan_bar} />
							</div>
						{/if}
						<div class="row">
							<span>{t.bible_authors_pick}</span>
							<div class="seg" role="group" aria-label={t.bible_authors_pick}>
								<button aria-pressed={preset === 'min'} disabled={!fathers} onclick={() => setPreset('min')}>{t.bible_authors_preset_min}</button>
								<button aria-pressed={preset === 'fathers'} disabled={!fathers} onclick={() => setPreset('fathers')}>{t.bible_authors_preset_fathers}</button>
								<button aria-pressed={preset === 'all'} disabled={!fathers} onclick={() => setPreset('all')}>{t.bible_authors_preset_all}</button>
							</div>
							<button class="tool" disabled={!fathers} onclick={() => openSheet({ kind: 'authors' })}><span>{t.bible_authors_pick}…</span></button>
						</div>
						<div class="row">
							<span>{t.bible_authors_minor}</span>
							<Toggle bind:checked={minor} />
						</div>
						<div class="row">
							<span>{t.bible_size}</span>
							<div class="sizes" role="group" aria-label={t.bible_size}>
								<button onclick={() => (sizeIdx = Math.max(0, sizeIdx - 1))} title={t.bible_smaller} disabled={sizeIdx === 0}>A−</button>
								<button onclick={() => (sizeIdx = Math.min(SIZES.length - 1, sizeIdx + 1))} title={t.bible_larger} disabled={sizeIdx === SIZES.length - 1}>A+</button>
							</div>
						</div>
					</div>
				{:else if sheetView.kind === 'search'}
					<form class="search" role="search" onsubmit={submitSearch}>
						<Search size={16} strokeWidth={2} aria-hidden="true" />
						<input bind:this={searchInput} bind:value={query} placeholder={t.bible_search_placeholder} aria-label={t.bible_search} disabled={searching} enterkeyhint="search" />
					</form>
					<div class="seg scope" role="group" aria-label={t.bible_search_scope}>
						<button type="button" aria-pressed={searchScope === 'book'} onclick={() => setScope('book')}>{t.bible_search_scope_book}</button>
						<button type="button" aria-pressed={searchScope === 'bible'} onclick={() => setScope('bible')}>{t.bible_search_scope_bible}</button>
					</div>
					{#if !sheetView.query}
						<p class="hint">{searchScope === 'bible' ? t.bible_search_hint_bible : t.bible_search_hint}</p>
					{:else if sheetView.hits.length === 0}
						<p>{t.bible_no_hits}</p>
					{:else}
						<ol>
							{#each sheetView.hits as h (`${h.book ?? ''}.${h.chapter}.${h.verse}`)}
								<li><a class="hit" href={href(h.book ?? chapter.book.slug, h.chapter, h.verse)} onclick={closeSheet}><span class="n">{h.book ? bookName(h.book, lang) : chapter.book.abbreviation} {h.chapter},{h.verse}</span>{' '}{h.text}</a></li>
							{/each}
						</ol>
						{#if sheetView.hits.length >= 40}<p class="hint">{t.bible_search_more}</p>{/if}
					{/if}
				{/if}
			</div>
		</div>
	{/if}

</div>

<style>
	.reader {
		--rubric: var(--red);
		--rubric-soft: color-mix(in srgb, var(--red) 11%, transparent);
		--serif: 'Linux Libertine', Georgia, 'Times New Roman', serif;
		--font-ui: Helvetica, Arial, 'Noto Sans', sans-serif;
		--measure: 40rem;
		--notes-w: 19rem;
		--rail-w: 9rem;
		font-family: var(--serif);
		font-size: var(--text-size, 1.0625rem);
		line-height: 1.65;
		color: var(--color-text-primary);
	}
	/* app.css sets the sans on `*`, which beats inheritance; the reader is serif
	   throughout and hands the sans out explicitly where the chrome needs it. */
	.reader :global(*) { font-family: inherit; }
	.reader.parallel { --measure: 58rem; }

	/* ---------- rail (wide screens) ---------- */
	.rail {
		display: none;
		position: sticky;
		top: calc(var(--header-h, 3rem) + 2rem);
		z-index: 5;
		align-self: start;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.9rem;
		font-family: var(--font-ui);
		font-size: 0.82rem;
		color: var(--color-text-secondary);
	}
	.rail .book {
		font-family: var(--serif);
		font-size: 1.35rem;
		line-height: 1.15;
		text-align: left;
		padding: 0.2rem 0.4rem;
		margin-left: -0.4rem;
		border: 0;
		background: none;
		color: var(--color-text-primary);
		border-radius: var(--radius-md);
		cursor: pointer;
		text-wrap: balance;
	}
	.rail .book { display: block; text-decoration: none; }
	.rail .book:hover { background: var(--color-bg-tertiary); }
	.stepper { display: inline-flex; align-items: center; border: 1px solid var(--color-border); border-radius: var(--radius-pill); overflow: hidden; }
	.stepper a, .stepper .dead, .stepper .ch { display: inline-flex; align-items: center; padding: 0.3rem 0.5rem; color: inherit; text-decoration: none; }
	.stepper a:hover { background: var(--color-bg-tertiary); }
	.stepper .dead { opacity: 0.3; }
	.stepper .ch { font-family: var(--serif); font-size: 1.05rem; min-width: 2.4rem; justify-content: center; font-variant-numeric: tabular-nums; border: 0; background: none; cursor: pointer; color: var(--color-text-primary); }
	.stepper .ch:hover { background: var(--color-bg-tertiary); }
	.seg { display: inline-flex; border: 1px solid var(--color-border); border-radius: var(--radius-pill); padding: 2px; }
	.rail .seg { flex-direction: column; border-radius: var(--radius-lg); align-self: stretch; }
	/* A label holds a hidden radio or checkbox in the script-free form; `:has(:checked)` is its pressed state. */
	.seg :is(button, a, label) { padding: 0.25rem 0.7rem; border-radius: var(--radius-pill); border: 0; background: none; color: var(--color-text-secondary); font: inherit; cursor: pointer; text-align: left; text-decoration: none; }
	.rail .seg :is(button, a, label) { border-radius: calc(var(--radius-lg) - 2px); }
	.seg :is(button[aria-pressed="true"], a.on, label:has(:checked)) { background: var(--color-text-primary); color: var(--color-bg-primary); }
	.seg button:disabled { opacity: 0.4; cursor: default; }
	.tools { display: flex; flex-direction: column; align-items: flex-start; gap: 0.35rem; }
	.tool {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.3rem 0.6rem;
		border-radius: var(--radius-pill);
		border: 1px solid var(--color-border);
		background: none;
		color: var(--color-text-secondary);
		font: inherit;
		cursor: pointer;
		text-decoration: none;
	}
	.tool:is([aria-pressed="true"], .on, :has(:checked)) { border-color: var(--rubric); color: var(--rubric); background: var(--rubric-soft); }
	.tool:disabled { opacity: 0.4; cursor: default; }
	/* The Fathers' toggle with the picker at its side, one pill. */
	.split { display: inline-flex; }
	.split .tool:first-child { border-top-right-radius: 0; border-bottom-right-radius: 0; }
	.split .pick { border-top-left-radius: 0; border-bottom-left-radius: 0; border-left: 0; padding: 0.3rem 0.45rem; }
	.split .tool.on + .pick { border-color: var(--rubric); color: var(--rubric); }
	.split .pick:hover:not(:disabled) { background: var(--rubric-soft); }
	.tool kbd { font: 0.68rem var(--font-ui); border: 1px solid var(--color-border); border-radius: 4px; padding: 0 0.3rem; margin-left: 0.15rem; }
	/* the reading log block in the rail */
	.log { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; padding-top: 0.75rem; border-top: 1px solid var(--color-border); align-self: stretch; }
	.ring-row { display: flex; align-items: center; gap: 0.5rem; }
	.ring { width: 2.4rem; height: 2.4rem; transform: rotate(-90deg); }
	.ring circle { fill: none; stroke: var(--color-border); stroke-width: 3; }
	.ring .fill { stroke: var(--rubric); stroke-linecap: round; transition: stroke-dasharray var(--transition-normal); }
	.ring-text { font-size: 0.75rem; line-height: 1.25; color: var(--color-text-secondary); }
	.ring-text b { color: var(--color-text-primary); font-weight: 600; }
	.tool.read[aria-pressed="true"] { border-color: var(--green); color: var(--green); background: color-mix(in srgb, var(--green) 12%, transparent); }
	/* The flame with "days" beneath, as the rosary shows it; the count is in the flame. */
	.streak-row { display: flex; flex-direction: column; align-items: center; align-self: flex-start; margin-left: -0.25rem; line-height: 1.2; }
	.streak-line { margin: 0; font-size: 0.7rem; color: var(--color-text-secondary); text-transform: uppercase; letter-spacing: 0.05em; }
	.next-plan { font-size: 0.78rem; color: var(--rubric); text-decoration: none; }
	.next-plan:hover { text-decoration: underline; }
	.next-plan.done { color: var(--green); }
	.end-sentinel { height: 1px; }
	.read-form { display: contents; }
	.read-row { display: flex; justify-content: flex-end; margin-top: 2rem; font-family: var(--font-ui); font-size: 0.9rem; }
	.dock .mark { width: 2.5rem; }
	.dock .mark[aria-pressed="true"] { color: var(--green); }
	.menu { position: relative; }
	/* Frosted like the nav's popovers (app.css → --glass-*). The rail is a
	 * sticky stacking context; its `z-index: 5` is what lifts this above
	 * the verses, which are positioned themselves. */
	.menu .pop {
		position: absolute;
		left: 0;
		top: calc(100% + 6px);
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		border: 1px solid var(--glass-border);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 24px var(--glass-shadow);
		padding: 0.35rem;
		min-width: 14rem;
		z-index: 40;
	}
	.pop button { display: flex; width: 100%; text-align: left; padding: 0.45rem 0.6rem; border-radius: var(--radius-sm); gap: 0.5rem; align-items: center; border: 0; background: none; color: var(--color-text-primary); font: inherit; cursor: pointer; }
	.pop button:hover { background: var(--color-bg-tertiary); }
	.pop button[role="menuitemradio"]::before { content: ''; width: 6px; height: 6px; border-radius: 50%; }
	.pop button[aria-checked="true"]::before { background: var(--rubric); }
	.sheet .author-list .lang-tag { margin-left: 0.2rem; padding: 0 0.25rem; border-radius: 3px; background: var(--color-text-secondary); color: var(--color-bg-primary); font-size: 0.62rem; font-weight: 600; vertical-align: middle; }
	.sizes { display: inline-flex; border: 1px solid var(--color-border); border-radius: var(--radius-pill); overflow: hidden; }
	.sizes :is(button, a, label) { padding: 0.3rem 0.7rem; border: 0; background: none; color: var(--color-text-secondary); font: inherit; cursor: pointer; text-decoration: none; }
	.sizes :is(button, a, label) + :is(button, a, label) { border-left: 1px solid var(--color-border); }
	.sizes :is(button, a, label):hover, .sizes label:has(:checked) { background: var(--color-bg-tertiary); color: var(--color-text-primary); }
	.sizes button:disabled { opacity: 0.4; cursor: default; }


	/* ---------- today's bar and the celebration (narrow screens) ---------- */
	.daybar { display: none; position: fixed; left: 0; right: 0; bottom: 0; height: 4px; z-index: 31; background: color-mix(in srgb, var(--color-border) 70%, transparent); pointer-events: none; transition: height var(--transition-normal); }
	.daybar .fill { display: block; height: 100%; background: var(--rubric); transition: width var(--transition-normal); }
	/* Goal reached: the bar has said what it had to say and thins to a green hairline. */
	.daybar.done { height: 1.5px; background: none; }
	.daybar.done .fill { background: var(--green); }
	@media (max-width: 1023px) {
		.daybar { display: block; }
	}
	.celebrate {
		position: fixed; inset: 0; z-index: 80;
		display: grid; place-items: center;
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		font-family: var(--font-ui);
	}
	.celebrate-dismiss { position: absolute; inset: 0; border: 0; padding: 0; background: none; cursor: pointer; }
	.celebrate-dismiss:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -4px; }
	/* Above the dismiss button but click-through, so a click on the text dismisses too. */
	.celebrate-body { position: relative; pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: 0.6rem; text-align: center; padding: 1.5rem; }
	.big-ring { position: relative; width: 11rem; height: 11rem; display: grid; place-items: center; margin-bottom: 0.5rem; }
	.big-ring svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
	.big-ring circle { fill: none; stroke: var(--color-border); stroke-width: 2.6; }
	.big-ring .fill { stroke: var(--rubric); stroke-linecap: round; transition: stroke-dasharray 1400ms cubic-bezier(0.2, 0.7, 0.2, 1); }
	.big-ring .fill.done { stroke: var(--green); }
	.big-ring-text { position: relative; font-size: 1.1rem; color: var(--color-text-secondary); }
	.big-ring-text b { font-size: 2.2rem; font-weight: 700; color: var(--color-text-primary); }
	.celebrate-title { margin: 0; font-family: var(--serif); font-size: 1.7rem; color: var(--color-text-primary); }
	.celebrate-sub { margin: 0; font-size: 0.95rem; color: var(--color-text-secondary); }
	.celebrate-streak { display: flex; flex-direction: column; align-items: center; margin-top: 0.75rem; transform: scale(1.35); transform-origin: top center; }
	.celebrate-streak .streak-line { margin-top: 0.2rem; }
	@media (prefers-reduced-motion: reduce) {
		.big-ring .fill { transition: none; }
	}

	/* ---------- dock (narrow screens) ---------- */
	.dock {
		display: none;
		position: fixed;
		left: 50%;
		bottom: max(12px, calc(env(safe-area-inset-bottom, 0px) + 8px));
		transform: translateX(-50%);
		z-index: 30;
		align-items: center;
		gap: 0.1rem;
		padding: 0.25rem 0.35rem;
		max-width: calc(100vw - 1.5rem);
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		border: 1px solid var(--glass-border);
		box-shadow: 0 4px 24px var(--glass-shadow);
		border-radius: var(--radius-pill);
		font-family: var(--font-ui);
		transition: transform var(--transition-normal), opacity var(--transition-normal);
	}
	.dock.away { transform: translate(-50%, calc(100% + 24px)); opacity: 0; pointer-events: none; }
	.dock .step, .dock .aa, .dock .find, .dock .mark, .dock .where {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 2.5rem;
		border: 0;
		background: none;
		color: var(--color-text-primary);
		text-decoration: none;
		border-radius: var(--radius-pill);
		cursor: pointer;
	}
	.dock .step { width: 2.5rem; }
	.dock .dead { opacity: 0.3; }
	.dock .where { font-family: var(--serif); font-size: 1.1rem; padding: 0 0.5rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 11rem; }
	.dock .sep { width: 1px; height: 1.4rem; background: var(--color-border); margin: 0 0.3rem; }
	.dock .aa { font-family: var(--serif); font-size: 1.1rem; width: 2.5rem; }
	.dock .find { width: 2.5rem; }
	.dock .step:active, .dock .aa:active, .dock .find:active, .dock .where:active { background: var(--color-bg-tertiary); }

	/* ---------- page ---------- */
	.page {
		display: grid;
		grid-template-columns: minmax(0, var(--measure));
		gap: 3rem;
		justify-content: center;
		padding: 2.5rem 1.5rem 4rem;
		position: relative;
	}
	@media (min-width: 1024px) {
		.rail { display: flex; }
		.page { grid-template-columns: var(--rail-w) minmax(0, var(--measure)); gap: 2.5rem; }
		.margin-notes .page { grid-template-columns: var(--rail-w) minmax(0, var(--measure)) var(--notes-w); }
	}
	.text { min-width: 0; }

	/* Title on the left, the plan's continuation as an outline pill on the right; the commentators' discs run underneath both. */
	.chapter-head { margin: 0 0 1.5rem; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; column-gap: 1rem; }
	.chapter-head .commentaries { grid-column: 1 / -1; }
	.chapter-head .continue { margin-top: 0.3rem; padding: 0.35rem 0.8rem; border: 1px solid var(--rubric); border-radius: var(--radius-pill); color: var(--rubric); text-decoration: none; font-family: var(--font-ui); font-size: 0.82rem; font-weight: 600; white-space: nowrap; }
	.chapter-head .continue:hover { background: color-mix(in srgb, var(--red) 11%, transparent); }
	.chapter-head .kicker { font-family: var(--font-ui); font-size: 0.8rem; color: var(--color-text-secondary); margin: 0 0 0.25rem; }
	.chapter-head h1 { font-weight: 400; font-size: 2.1rem; line-height: 1.15; margin: 0; text-wrap: balance; }
	.chapter-head h1 .num { color: var(--rubric); }
	.commentaries { display: flex; align-items: center; gap: 0.35rem; margin-top: 0.9rem; font-family: var(--font-ui); }
	.commentaries .label { font-size: 0.78rem; color: var(--color-text-secondary); margin-right: 0.35rem; }
	.commentaries .disc { position: relative; display: inline-flex; border-radius: 50%; transition: transform var(--transition-fast); }
	.commentaries .disc:hover { transform: translateY(-2px); }
	.commentaries .tip { position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%); padding: 0.2rem 0.5rem; border-radius: var(--radius-sm); background: var(--color-text-primary); color: var(--color-bg-primary); font-size: 0.72rem; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity var(--transition-fast); }
	.commentaries .disc:hover .tip, .commentaries .disc:focus-visible .tip { opacity: 1; }
	.v .fathers { display: flex; justify-content: flex-end; margin-top: 0.2rem; }
	.v .cited { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.35rem; justify-content: flex-end; margin-top: 0.2rem; font-family: var(--font-ui); font-size: 0.72rem; }
	.v .cited-label { color: var(--color-text-secondary); letter-spacing: 0.06em; }
	.v .cited .cref { padding: 0 0.35rem; border-radius: var(--radius-sm); background: var(--color-bg-tertiary); color: var(--color-text-secondary); text-decoration: none; font-variant-numeric: tabular-nums; }
	.v .cited .cref:hover, .v .cited .cref:focus-visible { background: var(--color-primary); color: var(--color-text-on-primary); }
	.pop .pop-sep { height: 1px; background: var(--color-border); margin: 0.25rem 0; }
	.pop button:disabled { opacity: 0.4; cursor: default; }
	.sheet .father-head { display: flex; align-items: center; gap: 0.7rem; margin: 0 -0.5rem 0.8rem; padding: 0.4rem 0.5rem; border-radius: var(--radius-md); color: inherit; text-decoration: none; }
	.sheet .father-head:active, .sheet .father-head:hover { background: var(--color-bg-secondary); }
	.sheet .father-head b { font-family: var(--serif); font-size: 1.05rem; font-weight: 400; color: var(--color-text-primary); }
	.sheet .father-head small { color: var(--color-text-secondary); }
	.sheet .range { font-size: 0.75rem; color: var(--rubric); margin: 0.6rem 0 0.2rem; }
	.sheet .author-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.3rem; }
	.sheet .author-list button { all: unset; cursor: pointer; display: flex; align-items: center; gap: 0.7rem; width: 100%; padding: 0.35rem 0.4rem; border-radius: var(--radius-sm); }
	.sheet .author-list button:hover { background: var(--color-bg-tertiary); }
	.sheet .author-list small { margin-left: auto; color: var(--color-text-tertiary); }
	.sheet .picker { display: flex; flex-direction: column; gap: 0.7rem; }
	.sheet .picker .seg { flex-wrap: wrap; align-self: flex-start; }
	.sheet .picker .seg button { padding: 0.35rem 0.7rem; font-size: 0.85rem; }
	.sheet .picker-search { border: 1px solid var(--color-border); border-radius: var(--radius-pill); padding: 0.45rem 0.9rem; background: var(--color-bg-tertiary); color: var(--color-text-primary); font: inherit; font-family: var(--font-ui); }
	.sheet .picker .hint { margin: 0; font-size: 0.85rem; color: var(--color-text-secondary); }
	.sheet .picker .minor-row { display: flex; flex-direction: column; gap: 0.1rem; }
	.sheet .picker .langs-row { display: flex; flex-direction: column; gap: 0.35rem; margin-top: 0.6rem; }
	.sheet .picker .langs-row .seg { align-self: flex-start; }
	.sheet .picker .author-list button { gap: 0.6rem; }
	.sheet .picker .author-list button[aria-pressed="true"] { background: var(--rubric-soft); }
	.sheet .pick-name { display: flex; flex-direction: column; line-height: 1.25; }
	.sheet .pick-name small { margin: 0; font-size: 0.72rem; color: var(--color-text-tertiary); }
	.sheet .picker .check { margin-left: auto; color: var(--rubric); font-weight: 700; }

	.intro {
		font-family: var(--font-ui);
		border-left: 2px solid color-mix(in srgb, var(--rubric) 40%, transparent);
		padding: 0.1rem 0 0.1rem 1rem;
		margin: 0 0 2rem;
		color: var(--color-text-secondary);
		font-size: 0.92em;
		line-height: 1.55;
	}
	.intro .label { margin: 0; font-size: 0.8rem; }
	.intro p { margin: 0.5rem 0 0; }

	/* verses */
	.v { position: relative; margin: 0 0 0.6em; }
	/* A verse reached by its fragment lands mid-screen, not jammed under the
	   header — and does so from CSS alone, so `/lk/24#v1` centres with
	   JavaScript off. Every scroll that can pick this verse honours
	   `scroll-margin`: the browser's own fragment scroll on a cold load, the
	   `scrollIntoView()` SvelteKit does on a client-side arrival, the
	   `location.replace('#v1')` it fires a tick later to set the sequential
	   focus starting point (that one used to undo our centring — it re-scrolls
	   to the top of the target and, because the hash resolved, deliberately
	   does not restore the scroll position), and `highlightTarget()` below.
	   Both edges carry the same margin so `block: 'center'` stays honest: it
	   centres the margin box, which is only the verse's own box if the two
	   are equal. Half a viewport less a couple of lines puts the *text*, not
	   its top edge, on the middle line.

	   Where the middle line is out of reach — the opening verses, which have
	   no half-screen above them to give away — the scroll clamps at 0 and the
	   verse simply sits where the chapter puts it. The header is `sticky`, so
	   it holds its own space there and the verse stays below it rather than
	   under it; that is the failure mode we want, and it costs nothing to
	   ask for the centre first. */
	.v { scroll-margin-block: calc(50vh - 2rem); }
	@supports (height: 1svh) {
		.v { scroll-margin-block: calc(50svh - 2rem); }
	}
	.v .n {
		position: absolute;
		left: -3rem;
		width: 2.4rem;
		text-align: right;
		top: 0.1em;
		font-family: var(--font-ui);
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--rubric);
		font-variant-numeric: tabular-nums;
		background: none;
		border: 0;
		padding: 0;
		cursor: pointer;
		line-height: inherit;
	}
	.v .n:hover { text-decoration: underline; }
	.v.target { background: var(--rubric-soft); box-shadow: 0 0 0 0.5rem var(--rubric-soft); border-radius: 2px; }
	.v.lit .primary { background: linear-gradient(transparent 62%, var(--rubric-soft) 62%); }
	.v .la { display: block; color: var(--color-text-secondary); font-size: 0.92em; line-height: 1.5; margin: 0.15em 0 0.55em; }
	.cols { display: block; }
	.parallel .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; align-items: start; }
	.parallel .secondary { color: var(--color-text-secondary); }
	.no-markers :global(.fn) { display: none; }

	/* inline notes */
	.v .inline {
		display: none;
		font-family: var(--font-ui);
		font-size: 0.86rem;
		line-height: 1.5;
		color: var(--color-text-secondary);
		margin: 0.3rem 0 0.9rem;
		padding-left: 1rem;
		border-left: 2px solid var(--color-border);
	}
	.inline-notes .v .inline { display: block; }
	/* A narrow screen has no margin, so the notes a wide screen sets beside
	   the verse go under it — the phone's form offers only that or none. */
	@media (max-width: 1023px) {
		.margin-notes .v .inline { display: block; }
	}
	.inline ol, .notes ol, .sheet ol { list-style: none; margin: 0; padding: 0; }
	.inline li, .notes li { margin: 0 0 0.35rem; }
	.nn { color: var(--rubric); font-family: var(--font-ui); font-size: 0.7rem; font-weight: 700; margin-right: 0.35rem; vertical-align: 0.15em; }
	/* The highlight is painted, never laid out. Padding here would grow the
	   <li>: the 0.4rem on the left was clawed back by a negative margin but the
	   0.4rem on the right narrowed the content box, so the note re-wrapped under
	   the cursor, and the 0.15rem above and below moved the text down and every
	   note after it — in the margin column doubly so, since layoutNotes stacks
	   the groups by their measured height. A spread box-shadow bleeds the same
	   colour outward from a box that has not changed size. Same trick as
	   `.v.target`. */
	.notes li.on, .inline li.on, .sheet li.on { background: var(--rubric-soft); box-shadow: 0 0 0 0.3rem var(--rubric-soft); border-radius: var(--radius-sm); }

	/* marginalia */
	.notes { display: none; anchor-name: --notes-col; font-family: var(--font-ui); font-size: 0.86rem; line-height: 1.5; color: var(--color-text-secondary); }
	@media (min-width: 1024px) {
		.margin-notes .notes { display: block; }
	}
	/* The column starts at the first annotated verse by CSS anchor and spans
	 * the aside by another, its groups stacked in flow; once measured (see
	 * layoutNotes) each group is pinned beside its verse. Its containing
	 * block is `.page` (the aside is unpositioned on purpose). Without
	 * anchors the stack sits in the aside and starts at its top. */
	.notes .ngs { position: absolute; top: anchor(top); left: anchor(--notes-col left); right: anchor(--notes-col right); }
	@supports not (anchor-name: --v) {
		.notes .ngs { position: relative; top: auto; left: auto; right: auto; }
	}
	.notes .ng { position: relative; margin: 0 0 0.6rem; }
	/* `placed` is set by layoutNotes, not the template: :global keeps Svelte
	 * from dropping the rule as unused. */
	.notes:global(.placed) .ng { position: absolute; left: 0; right: 0; margin: 0; transition: top 420ms cubic-bezier(0.2, 0.7, 0.2, 1); }
	@media (prefers-reduced-motion: reduce) {
		.notes:global(.placed) .ng { transition: none; }
	}
	.notes-empty { font-family: var(--font-ui); font-size: 0.8rem; }

	/* chapter footer nav */
	.chapter-nav { display: flex; justify-content: space-between; gap: 1rem; margin-top: 3rem; padding-top: 1.25rem; border-top: 1px solid var(--color-border); font-family: var(--font-ui); font-size: 0.9rem; }
	.chapter-nav a { text-decoration: none; color: var(--color-text-secondary); display: inline-flex; flex-direction: column; gap: 0.1rem; }
	.chapter-nav a small { font-size: 0.75rem; opacity: 0.8; }
	.chapter-nav a:hover { color: var(--rubric); }
	.chapter-nav .next { text-align: right; align-items: flex-end; }

	.sheet .n { font-family: var(--font-ui); font-size: 0.68rem; font-weight: 700; color: var(--rubric); margin-right: 0.35rem; vertical-align: 0.2em; }
	.sheet .more { color: var(--color-text-secondary); font-family: var(--font-ui); font-size: 0.78rem; }

	/* sheet */
	.scrim { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 60; border: 0; opacity: 0; transition: opacity 200ms; }
	.scrim.in { opacity: 1; }
	.sheet {
		position: fixed;
		left: 0; right: 0; bottom: 0;
		z-index: 61;
		background: var(--color-surface);
		border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		box-shadow: var(--shadow-lg);
		max-height: 78vh;
		display: flex;
		flex-direction: column;
		transform: translateY(100%);
		transition: transform 220ms ease;
	}
	.sheet.in { transform: translateY(0); }
	.sheet .grab { width: 2.4rem; height: 4px; border-radius: 2px; background: var(--color-border); margin: 0.55rem auto 0.25rem; }
	.sheet header { display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem 0.6rem; font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border); }
	.sheet header strong { font-family: var(--serif); font-size: 1.05rem; color: var(--color-text-primary); font-weight: 400; }
	.sheet header .back { padding: 0.3rem 0.5rem; margin-left: -0.5rem; border: 0; background: none; color: var(--rubric); font: inherit; cursor: pointer; }
	.sheet header .close { margin-left: auto; padding: 0.3rem; border: 0; background: none; color: inherit; cursor: pointer; display: inline-flex; }
	.sheet .body { font-family: var(--font-ui); overflow: auto; padding: 0.9rem 1rem calc(1.5rem + env(safe-area-inset-bottom)); font-size: 0.95rem; line-height: 1.55; color: var(--color-text-secondary); }
	.sheet .body li { margin: 0 0 0.6rem; }
	.sheet .jump, .sheet .hit { color: var(--rubric); text-decoration: none; }
	.sheet .hit { color: inherit; display: block; font-family: var(--serif); }
	.sheet .hit .n { color: var(--rubric); }
	.sheet .books { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.25rem 1rem; }
	.sheet .books h4 { grid-column: 1 / -1; margin: 0.6rem 0 0.2rem; font-family: var(--font-ui); font-size: 0.75rem; color: var(--color-text-secondary); font-weight: 600; }
	.sheet .books a, .sheet .books .soon { text-align: left; padding: 0.35rem 0.4rem; border-radius: var(--radius-sm); font-family: var(--serif); text-decoration: none; color: var(--color-text-primary); }
	.sheet .books a:hover, .sheet .books a.cur { background: var(--rubric-soft); color: var(--rubric); }
	.sheet .books .soon { opacity: 0.4; }
	.sheet { max-width: 44rem; margin-inline: auto; }
	.sheet .sheet-h { margin: 0 0 0.4rem; font-family: var(--font-ui); font-size: 0.75rem; color: var(--color-text-secondary); font-weight: 600; }
	.sheet .chapters + .books { margin-top: 1rem; }
	.sheet .settings { display: flex; flex-direction: column; gap: 0.9rem; font-family: var(--font-ui); }
	.sheet .settings .row { display: flex; flex-direction: column; gap: 0.35rem; }
	.sheet .settings .row > span { font-size: 0.75rem; font-weight: 600; }
	.sheet .settings .seg { flex-wrap: wrap; align-self: flex-start; }
	.sheet .settings .seg button { padding: 0.4rem 0.8rem; }
	.sheet .settings .tool { align-self: flex-start; }
	.sheet .settings .sizes { align-self: flex-start; }
	.sheet .search {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		padding: 0.5rem 1rem;
		background: var(--color-bg-tertiary);
		color: var(--color-text-secondary);
		font-family: var(--font-ui);
		margin-bottom: 0.9rem;
	}
	.sheet .search input { flex: 1; border: 0; background: none; font: inherit; font-size: 1rem; color: var(--color-text-primary); outline: none; min-width: 0; }
	.sheet .hint { font-family: var(--font-ui); font-size: 0.85rem; }
	.sheet .scope { margin: -0.4rem 0 0.9rem; font-family: var(--font-ui); font-size: 0.85rem; }
	.sheet .chapters { display: grid; grid-template-columns: repeat(auto-fill, minmax(2.8rem, 1fr)); gap: 0.35rem; }
	.sheet .chapters a { display: block; text-align: center; padding: 0.5rem 0; border: 1px solid var(--color-border); border-radius: var(--radius-sm); text-decoration: none; color: inherit; font-variant-numeric: tabular-nums; }
	.sheet .chapters a.cur { background: var(--rubric); color: var(--color-bg-primary); border-color: var(--rubric); }


	@media (max-width: 1023px) {
		.dock { display: flex; }
		.page { padding: 1.25rem 1rem calc(5.5rem + env(safe-area-inset-bottom, 0px)); }
		/* The number floats into the first line instead of sitting in a gutter. */
		.v .n { position: static; float: left; width: auto; font-size: 0.72rem; margin: 0.15em 0.4rem 0 0; line-height: 1.2; }
		.chapter-head h1 { font-size: 1.7rem; }
		.chapter-nav a small { display: none; }
	}
	@media (prefers-reduced-motion: reduce) {
		.sheet, .scrim, .dock, .notes .ng { transition: none; }
	}

	/* ---------- without script ---------- */
	/* The display form, a <details> the reader opens: in the rail on wide
	   screens, above the chapter on narrow ones. Hidden wherever the script-
	   driven controls work — a browser that does not know the media feature
	   is one running script, which those controls serve — and with it go the
	   controls that only the script can answer: the notes menu, the picker,
	   search. Last in the sheet on purpose: the rail
	   and the dock give those controls a display of their own at the same
	   specificity, and the later rule wins. */
	.prefs { display: none; font-family: var(--font-ui); font-size: 0.82rem; color: var(--color-text-secondary); align-self: stretch; }
	.prefs-toggle { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (scripting: none) {
		.rail .prefs { display: block; }
		.prefs-toggle:checked ~ .nojs-scrim { display: block; }
		.prefs-toggle:checked ~ .nojs-sheet { display: flex; }
		.rail .menu, .rail .pick, .rail .find, .dock .find { display: none; }
		/* With the form open the sticky rail outgrows the viewport, and a sticky
		   box's overflow never scrolls into view; so the rail scrolls itself. */
		.rail { max-height: calc(100vh - var(--header-h, 3rem) - 3rem); overflow-y: auto; }
	}
	.prefs summary { cursor: pointer; font-weight: 600; color: var(--color-text-primary); padding: 0.3rem 0; }
	/* The rail's controls, drawn around form fields: the box sits hidden in its
	   label and the label shows the state (see `.seg`, `.tool`, `.sizes`). */
	.prefs-form { display: flex; flex-direction: column; gap: 0.9rem; padding: 0.4rem 0 0.2rem; }
	.prefs .row { display: flex; flex-direction: column; align-items: flex-start; gap: 0.4rem; }
	.prefs .row > span { font-size: 0.75rem; font-weight: 600; color: var(--color-text-primary); }
	.prefs .pills { display: flex; flex-wrap: wrap; gap: 0.35rem; }
	.rail .prefs .pills { flex-direction: column; align-items: flex-start; }
	.prefs .seg { flex-wrap: wrap; }
	.prefs label { position: relative; }
	.prefs label input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
	.prefs label:has(:disabled) { opacity: 0.4; cursor: default; }
	.prefs label:has(:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 2px; }
	.prefs .sizes label { font-family: var(--serif); line-height: 1; padding-block: 0.4rem; }
	.prefs .apply { align-self: flex-start; padding: 0.4rem 1rem; border-radius: var(--radius-pill); border: 1px solid var(--color-text-primary); background: var(--color-text-primary); color: var(--color-bg-primary); font: inherit; font-weight: 600; cursor: pointer; }
	/* The phone sheet: the script-driven one's shape, opened by the checkbox instead of a class. */
	.nojs-scrim { display: none; position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.35); }
	.nojs-sheet {
		position: fixed;
		left: 0; right: 0; bottom: 0;
		z-index: 61;
		max-width: 44rem;
		margin-inline: auto;
		max-height: 78vh;
		flex-direction: column;
		background: var(--color-surface);
		border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		box-shadow: var(--shadow-lg);
		font-size: 0.95rem;
	}
	.nojs-sheet header { display: flex; align-items: center; gap: 0.5rem; padding: 0.8rem 1rem 0.6rem; border-bottom: 1px solid var(--color-border); }
	.nojs-sheet header strong { font-family: var(--serif); font-size: 1.05rem; color: var(--color-text-primary); font-weight: 400; }
	.nojs-sheet header .close { margin-left: auto; padding: 0.3rem; display: inline-flex; cursor: pointer; }
	.nojs-sheet .body { overflow: auto; padding: 0.9rem 1rem calc(1.5rem + env(safe-area-inset-bottom)); }
	.nojs-sheet .prefs-form { gap: 1rem; padding: 0; }
	.nojs-sheet .seg :is(label) { padding: 0.4rem 0.8rem; }
	.nojs-sheet .tool { padding: 0.4rem 0.8rem; }
</style>
