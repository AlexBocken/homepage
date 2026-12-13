/**
 * Where news comes from: the own SearXNG instance (JSON API, news category)
 * and Google News RSS as a second source. Both are parsed to the same shape;
 * URLs are canonicalised so the same article from two sources counts once.
 */
import { fold } from '#lib/memento/text.ts';

export interface Found {
	url: string;
	title: string;
	source: string;
	/** ISO date (day precision is enough), or null. */
	publishedAt: string | null;
	snippet: string;
	/** Article text can't be fetched (e.g. Google News' redirect links). */
	snippetOnly?: boolean;
}

const TRACKING = /^(utm_|fbclid$|gclid$|mc_|ref$|ref_src$|cmpid$|wt_mc$|ns_)/i;

/** Lower-case host, no tracking parameters, no fragment, no trailing slash. */
export function canonicalUrl(raw: string): string {
	try {
		const u = new URL(raw);
		u.hash = '';
		u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
		for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
		if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
		return u.toString();
	} catch {
		return raw.trim();
	}
}

const titleTokens = (t: string) => new Set(fold(t).split(' ').filter((w) => w.length > 2));

/** Same story, different outlet or headline tweak: token overlap (Jaccard) ≥ 0.8. */
export function similarTitle(a: string, b: string): boolean {
	const A = titleTokens(a);
	const B = titleTokens(b);
	if (!A.size || !B.size) return false;
	let common = 0;
	for (const w of A) if (B.has(w)) common++;
	return common / (A.size + B.size - common) >= 0.8;
}

/** Drop items already known (by URL or a near-identical title) and repeats within the batch. */
export function dedupe(items: Found[], knownUrls: Set<string>, knownTitles: string[]): Found[] {
	const out: Found[] = [];
	for (const it of items) {
		const url = canonicalUrl(it.url);
		if (knownUrls.has(url)) continue;
		if ([...knownTitles, ...out.map((o) => o.title)].some((t) => similarTitle(t, it.title))) continue;
		out.push({ ...it, url });
	}
	return out;
}

const day = (s: unknown): string | null => {
	if (typeof s !== 'string' || !s) return null;
	const d = new Date(s);
	return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/** SearXNG `format=json` results. */
export function parseSearxng(json: unknown): Found[] {
	const results = (json as { results?: unknown[] })?.results;
	if (!Array.isArray(results)) return [];
	return results
		.map((r) => r as Record<string, unknown>)
		.filter((r) => typeof r.url === 'string' && typeof r.title === 'string')
		.map((r) => ({
			url: String(r.url),
			title: String(r.title).trim(),
			source: (() => {
				try {
					return new URL(String(r.url)).hostname.replace(/^www\./, '');
				} catch {
					return '';
				}
			})(),
			publishedAt: day(r.publishedDate ?? r.pubdate),
			snippet: typeof r.content === 'string' ? r.content.trim() : ''
		}));
}

const decodeEntities = (s: string) =>
	s
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&');
const stripTags = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (item: string, name: string) => {
	const mt = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(item);
	return mt ? decodeEntities(mt[1]).trim() : '';
};

/** Google News RSS. Its links are redirects that need a browser, so only title + snippet are usable. */
export function parseGoogleNewsRss(xml: string): Found[] {
	const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
	return items
		.map((it) => {
			const source = stripTags(tag(it, 'source'));
			let title = stripTags(tag(it, 'title'));
			// "Headline - Outlet" → "Headline"
			if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
			return {
				url: tag(it, 'link'),
				title,
				source,
				publishedAt: day(tag(it, 'pubDate')),
				snippet: stripTags(tag(it, 'description')),
				snippetOnly: true
			};
		})
		.filter((f) => f.url && f.title);
}

export interface SearchOptions {
	lang: 'de' | 'en';
	searxngUrl?: string;
	fetchImpl?: typeof fetch;
	/** Only the last week's news. */
	recent?: boolean;
}

const UA = 'Mozilla/5.0 (compatible; MementoResearch/1.0; +https://bocken.org)';

/** Search both sources for one query; failures are reported, not thrown. */
export async function searchNews(query: string, o: SearchOptions): Promise<{ found: Found[]; problems: string[] }> {
	const f = o.fetchImpl ?? fetch;
	const found: Found[] = [];
	const problems: string[] = [];
	if (o.searxngUrl) {
		const u = new URL('/search', o.searxngUrl);
		u.searchParams.set('q', query);
		u.searchParams.set('format', 'json');
		u.searchParams.set('categories', 'news');
		u.searchParams.set('language', o.lang === 'de' ? 'de-CH' : 'en');
		if (o.recent !== false) u.searchParams.set('time_range', 'week');
		try {
			const r = await f(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
			if (r.ok) found.push(...parseSearxng(await r.json()));
			else problems.push(`SearXNG ${r.status} for "${query}"`);
		} catch (e) {
			problems.push(`SearXNG: ${e instanceof Error ? e.message : String(e)}`);
		}
	}
	const g = new URL('https://news.google.com/rss/search');
	g.searchParams.set('q', `${query}${o.recent !== false ? ' when:7d' : ''}`);
	g.searchParams.set('hl', o.lang === 'de' ? 'de' : 'en-GB');
	g.searchParams.set('gl', 'CH');
	g.searchParams.set('ceid', o.lang === 'de' ? 'CH:de' : 'CH:en');
	try {
		const r = await f(g, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
		if (r.ok) found.push(...parseGoogleNewsRss(await r.text()));
		else problems.push(`Google News ${r.status} for "${query}"`);
	} catch (e) {
		problems.push(`Google News: ${e instanceof Error ? e.message : String(e)}`);
	}
	return { found, problems };
}
