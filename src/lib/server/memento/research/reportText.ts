/**
 * The deterministic half of reading a report: which pages are worth the
 * model's time, whether a quote the model gave really is on the page, and
 * which search hit is most likely the report itself. No I/O, no model.
 */
import { fold } from '#lib/memento/text.ts';
import type { ReportKind } from '#lib/memento/types.ts';

/** Folded, without any spaces: robust to line breaks and hyphenation in PDF text. */
export const squash = (s: string) => fold(s).replace(/ /g, '');

type Topic = 'letter' | 'strategy' | 'outlook' | 'figures' | 'relevant' | 'risk' | 'leadership';

/** Folded keyword stems per topic (matched as substrings of the folded page). */
const KEYWORDS: Record<Topic, string[]> = {
	letter: ['aktionar', 'shareholder', 'brief an', 'letter to', 'vorwort', 'editorial', 'interview mit', 'liebe leserin', 'dear reader'],
	strategy: ['strategie', 'strategy', 'strategic', 'strategisch', 'prioritat', 'priorities', 'ambition', 'zielbild'],
	outlook: ['ausblick', 'outlook', 'prognose', 'guidance', 'erwarten fur', 'we expect'],
	figures: ['kennzahlen', 'key figures', 'auf einen blick', 'at a glance', 'highlights', 'umsatz', 'revenue', 'betriebsertrag', 'reingewinn', 'net profit', 'ebit', 'mitarbeitende', 'employees', 'vollzeitstellen'],
	relevant: ['digital', 'informatik', 'cyber', 'informationssicherheit', 'security', 'cloud', 'identit', 'zugriff', 'access management', 'transformation', 'kunstliche intelligenz', 'artificial intelligence', 'datenschutz', 'data protection'],
	risk: ['risiko', 'risiken', 'risk'],
	leadership: ['konzernleitung', 'geschaftsleitung', 'verwaltungsrat', 'executive board', 'board of directors', 'group executive', 'management board', 'direktion']
};
const WEIGHT: Record<Topic, number> = { letter: 3, strategy: 2, outlook: 3, figures: 2, relevant: 2, risk: 1, leadership: 3 };
const FIGURE_PAGE = ['kennzahlen', 'key figures', 'auf einen blick', 'at a glance', 'highlights'];

function count(hay: string, needle: string, cap = 3): number {
	let n = 0;
	for (let i = hay.indexOf(needle); i !== -1 && n < cap; i = hay.indexOf(needle, i + needle.length)) n++;
	return n;
}

export interface PageScore {
	page: number;
	score: number;
	/** Before weighting by position and tables: how much the page is about anything. */
	raw: number;
	best: Topic | null;
}

/**
 * Score each page (1-based) by topic keywords plus the user's own topics as
 * "relevant". Pages of tables (financial statements) and the back of the
 * report count less; the front, where letter and highlights live, more.
 */
export function scorePages(pages: string[], extraTopics: string[] = []): PageScore[] {
	const extra = extraTopics.map((t) => fold(t).trim()).filter((t) => t.length >= 3);
	return pages.map((text, i) => {
		const f = ` ${fold(text)} `;
		const words = f.split(' ').filter(Boolean);
		if (words.length < 40) return { page: i + 1, score: 0, raw: 0, best: null };
		let score = 0;
		let best: Topic | null = null;
		let bestScore = 0;
		for (const topic of Object.keys(KEYWORDS) as Topic[]) {
			let s = KEYWORDS[topic].reduce((a, k) => a + count(f, k), 0);
			if (topic === 'relevant') s += extra.reduce((a, k) => a + count(f, ` ${k}`), 0);
			s = Math.min(s, 6) * WEIGHT[topic];
			score += s;
			if (s > bestScore) [best, bestScore] = [topic, s];
		}
		const raw = score;
		const numeric = words.filter((w) => /^\d/.test(w)).length / words.length;
		if (numeric > 0.3 && !FIGURE_PAGE.some((k) => f.includes(k))) score *= 0.3;
		const pos = i / Math.max(1, pages.length);
		if (pos < 0.2) score *= 1.5;
		else if (pos > 0.6) score *= 0.6;
		return { page: i + 1, score, raw, best };
	});
}

/**
 * The pages to read: the best page for each topic first (so the outlook isn't
 * crowded out by ten strategy pages), then the highest scores. In page order.
 */
export function pickPages(pages: string[], max = 10, extraTopics: string[] = []): number[] {
	// Below 2 a page only brushed a keyword (a table that says "risk" once).
	const scored = scorePages(pages, extraTopics).filter((s) => s.raw >= 2 && s.score >= 1);
	const chosen = new Set<number>();
	for (const topic of Object.keys(KEYWORDS) as Topic[]) {
		const top = scored.filter((s) => s.best === topic).sort((a, b) => b.score - a.score)[0];
		if (top && chosen.size < max) chosen.add(top.page);
	}
	for (const s of [...scored].sort((a, b) => b.score - a.score)) {
		if (chosen.size >= max) break;
		chosen.add(s.page);
	}
	return [...chosen].sort((a, b) => a - b);
}

export interface Chunk {
	/** 1-based pages in this chunk. */
	pages: number[];
	text: string;
}

const CHUNK_CHARS = 5000;

/** One chunk per picked page; a short page takes the next one along. Each page is labelled. */
export function chunksFor(pages: string[], picked: number[]): Chunk[] {
	const clean = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
	const out: Chunk[] = [];
	const used = new Set<number>();
	for (const p of picked) {
		if (used.has(p)) continue;
		const nums = [p];
		used.add(p);
		let text = `[page ${p}]\n${clean(pages[p - 1] ?? '')}`;
		const next = p + 1;
		if (text.length < 1500 && next <= pages.length && !used.has(next)) {
			nums.push(next);
			used.add(next);
			text += `\n\n[page ${next}]\n${clean(pages[next - 1] ?? '')}`;
		}
		out.push({ pages: nums, text: text.slice(0, CHUNK_CHARS) });
	}
	return out;
}

/**
 * The page (1-based) on which the quote stands, or 0 when it isn't on any of
 * them — the fact is then dropped. Short quotes prove nothing and fail too.
 */
export function pageOfQuote(quote: string, pages: string[], candidates: number[]): number {
	const q = squash(quote);
	if (q.length < 15) return 0;
	for (const p of candidates) if (squash(pages[p - 1] ?? '').includes(q)) return p;
	return 0;
}

/** All digits of a figure's value appear on that page ("11,0 Mrd." and "11.0 bn" both → "110"). */
export function valueOnPage(value: string, page: string): boolean {
	const digits = value.replace(/\D/g, '');
	if (!digits) return true;
	return page.replace(/\D/g, '').includes(digits) || squash(page).includes(squash(value));
}

// ------------------------------------------------------------------ finding the report

const ANNUAL_WORDS = ['geschaftsbericht', 'annual report', 'annualreport', 'annual-report', 'jahresbericht', 'rapport annuel', 'rapport de gestion'];
const INTERIM_WORDS = ['halbjahr', 'half year', 'halfyear', 'half-year', 'interim', 'semester', 'zwischenbericht', 'q2'];
const PART_WORDS = ['vergutungsbericht', 'compensation report', 'nachhaltigkeit', 'sustainability', 'corporate governance', 'esg', 'kurzfassung', 'summary'];

const hostOf = (u: string) => {
	try {
		return new URL(u).hostname.toLowerCase().replace(/^www\./, '');
	} catch {
		return '';
	}
};
/** example.co.uk → co.uk is wrong, but good enough for .ch/.com/.de: the last two labels. */
const domainOf = (host: string) => host.split('.').slice(-2).join('.');

export interface Candidate {
	url: string;
	title: string;
}

/** How likely a search hit is the company's report for that year (≥ 6 is a match). */
export function scoreCandidate(c: Candidate, o: { company: string; website: string; kind: ReportKind; year: number }): number {
	const host = hostOf(c.url);
	if (!host) return -99;
	const text = ` ${fold(`${c.title} ${decodeURIComponent(c.url).replace(/[_/.-]+/g, ' ')}`)} `;
	let s = 0;
	if (/\.pdf($|[?#])/i.test(c.url)) s += 3;
	else if (/pdf/i.test(c.url)) s += 1;
	const site = o.website ? hostOf(o.website.startsWith('http') ? o.website : `https://${o.website}`) : '';
	if (site && domainOf(site) === domainOf(host)) s += 4;
	else {
		const tokens = fold(o.company).split(' ').filter((t) => t.length >= 3);
		if (tokens.some((t) => host.includes(t))) s += 1;
	}
	const y = String(o.year);
	if (text.includes(y) || text.includes(` ${y.slice(2)} `)) s += 2;
	else if (/\b20\d\d\b/.test(text)) s -= 3;
	const kindWords = o.kind === 'annual' ? ANNUAL_WORDS : INTERIM_WORDS;
	if (kindWords.some((w) => text.includes(w))) s += 2;
	if (o.kind === 'annual' && INTERIM_WORDS.some((w) => text.includes(w))) s -= 3;
	if (PART_WORDS.some((w) => text.includes(w))) s -= 2;
	return s;
}

export function bestCandidate(cands: Candidate[], o: Parameters<typeof scoreCandidate>[1]): Candidate | null {
	let best: Candidate | null = null;
	let bestScore = 5;
	for (const c of cands) {
		const s = scoreCandidate(c, o);
		if (s > bestScore) [best, bestScore] = [c, s];
	}
	return best;
}

/** PDF links on an investor-relations page (when the pasted link isn't the PDF). */
export function pdfLinks(html: string, base: string): Candidate[] {
	const out: Candidate[] = [];
	for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
		const href = m[1];
		if (!/pdf/i.test(href)) continue;
		try {
			out.push({ url: new URL(href, base).toString(), title: m[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() });
		} catch {
			/* bad href */
		}
	}
	return out;
}

/** Which report to look for in a given month: annual reports in spring, half-year ones in late summer. */
export function reportsInSeason(d = new Date()): { kind: ReportKind; year: number }[] {
	const m = d.getMonth() + 1;
	const y = d.getFullYear();
	if (m >= 2 && m <= 6) return [{ kind: 'annual', year: y - 1 }];
	if (m >= 8 && m <= 10) return [{ kind: 'interim', year: y }];
	return [];
}

/** The year a report covers, from its title or link; else the latest that should exist. */
export function guessYear(text: string, kind: ReportKind, d = new Date()): number {
	const now = d.getFullYear();
	const years = [...text.matchAll(/\b(20\d\d)\b/g)].map((m) => Number(m[1])).filter((y) => y <= now && y >= now - 10);
	if (years.length) return Math.max(...years);
	return kind === 'interim' ? (d.getMonth() >= 7 ? now : now - 1) : d.getMonth() >= 2 ? now - 1 : now - 2;
}
