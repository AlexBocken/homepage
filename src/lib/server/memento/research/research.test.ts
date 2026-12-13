// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { canonicalUrl, dedupe, parseGoogleNewsRss, parseSearxng, similarTitle, type Found } from './sources';
import { extractText } from './extract';
import { matchPeople } from './match';
import { classifyPrompt, parseClassified } from './llm';
import { queriesFor, watchedCompanies } from './run';
import { emptyContactInput, type CompanyDTO, type ContactDTO, type ProjectDTO } from '#lib/memento/types.ts';

describe('sources', () => {
	it('canonical URLs drop tracking, www and trailing slashes', () => {
		expect(canonicalUrl('https://www.NZZ.ch/wirtschaft/sbb-neuer-cio-ld.123/?utm_source=x&fbclid=y&page=2#top')).toBe(
			'https://nzz.ch/wirtschaft/sbb-neuer-cio-ld.123?page=2'
		);
	});
	it('near-identical headlines are the same story', () => {
		expect(similarTitle('SBB ernennt Petra Keller zur neuen CIO', 'SBB ernennt Petra Keller zur neuen CIO – NZZ')).toBe(true);
		expect(similarTitle('SBB ernennt neue CIO', 'Swisscom senkt Prognose')).toBe(false);
	});
	it('dedupe against known URLs, known titles and the batch itself', () => {
		const f = (url: string, title: string): Found => ({ url, title, source: '', publishedAt: null, snippet: '' });
		const out = dedupe(
			[f('https://a.ch/1?utm_campaign=z', 'Known story'), f('https://b.ch/2', 'SBB vergibt IAM-Auftrag an Partner'), f('https://c.ch/3', 'SBB vergibt IAM-Auftrag an Partner'), f('https://d.ch/4', 'Fresh one')],
			new Set(['https://a.ch/1']),
			['Something else entirely']
		);
		expect(out.map((o) => o.url)).toEqual(['https://b.ch/2', 'https://d.ch/4']);
	});
	it('parses SearXNG JSON', () => {
		const r = parseSearxng({
			results: [
				{ url: 'https://www.nzz.ch/a', title: ' SBB: neue CIO ', content: 'Die SBB …', publishedDate: '2026-11-27T08:00:00' },
				{ url: 'https://x.ch/b', title: 'No date' },
				{ title: 'no url' }
			]
		});
		expect(r).toEqual([
			{ url: 'https://www.nzz.ch/a', title: 'SBB: neue CIO', source: 'nzz.ch', publishedAt: '2026-11-27', snippet: 'Die SBB …' },
			{ url: 'https://x.ch/b', title: 'No date', source: 'x.ch', publishedAt: null, snippet: '' }
		]);
		expect(parseSearxng({ nope: 1 })).toEqual([]);
	});
	it('parses Google News RSS, stripping the outlet from the title', () => {
		const xml = `<rss><channel>
			<item><title>SBB ernennt neue CIO - NZZ</title><link>https://news.google.com/rss/articles/CBMi1</link>
			<pubDate>Fri, 27 Nov 2026 07:00:00 GMT</pubDate><description>&lt;a href="x"&gt;SBB ernennt neue CIO&lt;/a&gt;&amp;nbsp;NZZ</description>
			<source url="https://www.nzz.ch">NZZ</source></item>
			<item><title><![CDATA[UBS & Partner: Deal]]></title><link>https://news.google.com/rss/articles/CBMi2</link><source url="x">Reuters</source></item>
		</channel></rss>`;
		const r = parseGoogleNewsRss(xml);
		expect(r[0]).toMatchObject({ title: 'SBB ernennt neue CIO', source: 'NZZ', publishedAt: '2026-11-27', snippetOnly: true });
		expect(r[1].title).toBe('UBS & Partner: Deal');
	});
});

describe('extract', () => {
	it('keeps article paragraphs, drops chrome', async () => {
		const html = `<html><head><title>T</title><script>evil()</script></head><body>
			<nav><p>Home · News · Sport · Wetter · Kontakt · Impressum · Datenschutz</p></nav>
			<article><h1>SBB ernennt Petra Keller zur CIO</h1>
			<p>Die SBB hat Petra Keller per 1. Januar zur Chief Information Officer ernannt, wie das Unternehmen mitteilte.</p>
			<p>Kurz.</p>
			<p>Keller leitete zuvor das Identity- und Access-Management-Programm und folgt auf einen langjährigen Vorgänger.</p></article>
			<footer><p>© 2026 Verlag · Alle Rechte vorbehalten · Kontakt · Werbung · Abo bestellen</p></footer></body></html>`;
		const t = await extractText(html);
		expect(t.split('\n')).toEqual([
			'SBB ernennt Petra Keller zur CIO',
			'Die SBB hat Petra Keller per 1. Januar zur Chief Information Officer ernannt, wie das Unternehmen mitteilte.',
			'Keller leitete zuvor das Identity- und Access-Management-Programm und folgt auf einen langjährigen Vorgänger.'
		]);
		expect(t).not.toContain('evil');
	});
});

describe('match', () => {
	const people = [
		{ id: 'petra', given: 'Petra', family: 'Keller', aliases: [] },
		{ id: 'jurg', given: 'Jürg', family: 'Müller', aliases: [] },
		{ id: 'anna', given: 'Anna Maria', family: 'Roth', aliases: [] },
		{ id: 'tom', given: 'Thomas', family: 'Lindqvist', aliases: ['Tom'] }
	];
	it('finds full names in the text, either order, with umlauts folded', () => {
		expect(matchPeople('Die SBB ernennt Petra Keller. Juerg Mueller äusserte sich nicht.', [], people)).toEqual(['petra']);
		expect(matchPeople('Laut Müller, Jürg, ist das Projekt im Plan.', [], people)).toEqual(['jurg']);
		expect(matchPeople('Anna Roth (ETH) und Tom Lindqvist', [], people).sort()).toEqual(['anna', 'tom']);
	});
	it("uses the model's names, but only clear matches", () => {
		expect(matchPeople('', ['Jurg Muller'], people)).toEqual(['jurg']);
		expect(matchPeople('', ['P. Keller'], people)).toEqual(['petra']);
		expect(matchPeople('', ['Peter Kellermann', 'Keller'], people)).toEqual([]);
	});
	it('a family name alone is not enough', () => {
		expect(matchPeople('Keller-Sutter sprach im Bundesrat.', [], people)).toEqual([]);
	});
});

describe('llm output', () => {
	it('accepts well-formed replies, clamps and defaults', () => {
		expect(parseClassified('{"aboutCompany":true,"relevance":8,"category":"weird","summary":" Zwei  Sätze. ","peopleMentioned":["Petra Keller",""]}')).toEqual({
			aboutCompany: true,
			relevance: 0.8,
			category: 'other',
			summary: 'Zwei Sätze.',
			peopleMentioned: ['Petra Keller']
		});
	});
	it('rejects malformed ones instead of throwing', () => {
		expect(parseClassified('not json')).toBeNull();
		expect(parseClassified('{"relevance":0.5}')).toBeNull();
		expect(parseClassified('{"aboutCompany":true,"relevance":0.9,"category":"deal","summary":"","peopleMentioned":[]}')).toBeNull();
	});
	it('the prompt names the company, aliases and the language', () => {
		const p = classifyPrompt({ company: 'SBB', aliases: ['CFF'], title: 'T', text: 'X', lang: 'de' });
		expect(p).toContain('"SBB" (also known as "CFF")');
		expect(p).toContain('in German');
	});
});

describe('what gets researched', () => {
	const co = (id: string, newsWatch: CompanyDTO['newsWatch'], aliases: string[] = []): CompanyDTO => ({
		_id: id, name: id.toUpperCase(), aliases, website: '', industry: '', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '', newsWatch
	});
	const pr = (clientId: string, status: ProjectDTO['status']): ProjectDTO => ({
		_id: `p-${clientId}`, name: 'P', aliases: [], clientId, topics: [], period: null, status, location: '', notes: '', me: { involved: false, role: '' }
	});
	it('on, or auto while the client of an active or proposed project', () => {
		const companies = [co('sbb', 'auto'), co('ubs', 'auto'), co('eth', 'on'), co('zurich', 'off'), co('helvetia', 'auto')];
		const projects = [pr('sbb', 'active'), pr('ubs', 'done'), pr('zurich', 'active'), pr('helvetia', 'proposal')];
		expect(watchedCompanies({ companies, projects }).map((c) => c._id)).toEqual(['sbb', 'eth', 'helvetia']);
	});
	it('queries: the name, one alias, and the people I know best (not placeholders)', () => {
		const p = (id: string, given: string, closeness: number, stub = false) =>
			({ ...emptyContactInput(), _id: id, name: { given, family: 'X', display: '' }, closeness, stub, photos: [], employment: [], projects: [], lastContactAt: null, createdAt: '', updatedAt: '' }) as ContactDTO;
		expect(queriesFor(co('sbb', 'auto', ['CFF', 'FFS']), [p('a', 'Beat', 4), p('b', 'Petra', 5, true), p('c', 'Luca', 1)])).toEqual(['"SBB"', '"CFF"', '"Beat X" "SBB"']);
	});
});
