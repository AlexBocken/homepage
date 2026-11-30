// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bestCandidate, chunksFor, guessYear, pageOfQuote, pdfLinks, pickPages, reportsInSeason, scoreCandidate, valueOnPage } from './reportText';
import { parseBrief, parseFacts, reportDryRunLlm, FACTS_SCHEMA } from './reportLlm';

const filler = (n: number) => Array.from({ length: n }, (_, i) => `Satz ${i} mit allgemeinem Inhalt ohne besondere Bedeutung für irgendwen.`).join(' ');

describe('which pages to read', () => {
	const pages = [
		'Titel',
		`Brief an die Aktionärinnen und Aktionäre. ${filler(10)}`,
		`Kennzahlen auf einen Blick: Umsatz 4 210, Reingewinn 312, Mitarbeitende 12 400. ${filler(10)}`,
		...Array.from({ length: 10 }, () => filler(12)),
		`Unsere Strategie 2028 setzt auf digitale Transformation und Cyber Security. ${filler(10)}`,
		`Konzernleitung und Verwaltungsrat. ${filler(10)}`,
		...Array.from({ length: 10 }, () => filler(12)),
		`Ausblick: Wir erwarten für 2026 moderates Wachstum. ${filler(10)}`,
		...Array.from({ length: 6 }, (_, i) => `Anhang ${i} 1 234 5 678 9 012 3 456 7 890 1 234 5 678 9 012 3 456 7 890 1 234 5 678 9 012 3 456 7 890 risiko ${filler(2)}`)
	];
	it('one page per topic, then the best; tables and filler stay out', () => {
		const picked = pickPages(pages, 6);
		expect(picked).toEqual(expect.arrayContaining([2, 3, 14, 15, 26]));
		expect(picked.every((p) => p < 27)).toBe(true);
	});
	it("the user's topics count as relevant", () => {
		const withTopic = [...pages.slice(0, 5), `Das Projekt Zugriffsverwaltung neu. ${filler(10)}`];
		expect(pickPages(withTopic, 10, ['Zugriffsverwaltung'])).toContain(6);
	});
	it('chunks are labelled by page; a short page takes the next one', () => {
		const ch = chunksFor(['a'.repeat(3000), 'kurz', 'b'.repeat(100)], [1, 2]);
		expect(ch.map((c) => c.pages)).toEqual([[1], [2, 3]]);
		expect(ch[1].text).toContain('[page 3]');
	});
});

describe('checking the model', () => {
	const pages = ['Erste Seite.', 'Der Umsatz stieg auf CHF 4,2 Mrd. und lag 3 % über dem Vorjahr. Die Digi-\ntalisierung bleibt Priorität.'];
	it('a quote counts only when it is on the page (line breaks and hyphenation forgiven)', () => {
		expect(pageOfQuote('Die Digitalisierung bleibt Priorität', pages, [1, 2])).toBe(2);
		expect(pageOfQuote('Der Umsatz stieg auf CHF 4,2 Mrd.', pages, [1])).toBe(0);
		expect(pageOfQuote('Umsatz stieg auf CHF 5 Mrd', pages, [1, 2])).toBe(0);
		expect(pageOfQuote('Umsatz', pages, [2])).toBe(0);
	});
	it("a figure's digits must be on the page", () => {
		expect(valueOnPage('CHF 4.2 Mrd.', pages[1])).toBe(true);
		expect(valueOnPage('CHF 4.7 Mrd.', pages[1])).toBe(false);
	});
	it('parses facts, drops ones without a quote or a known kind', () => {
		const f = parseFacts(
			JSON.stringify({
				facts: [
					{ kind: 'figure', text: 'Umsatz gestiegen', quote: 'Der Umsatz stieg', label: 'Umsatz', value: 'CHF 4,2 Mrd.', change: '+3 %' },
					{ kind: 'gossip', text: 'x', quote: 'y' },
					{ kind: 'strategy', text: 'Ohne Beleg', quote: '' },
					{ kind: 'leadership', text: '', quote: 'Petra Keller, CIO', name: 'Petra Keller', role: 'CIO' }
				]
			})
		);
		expect(f?.map((x) => x.kind)).toEqual(['figure', 'leadership']);
		const g = parseFacts(JSON.stringify({ facts: [
			{ kind: 'figure', text: 'x', quote: 'q', label: 'Umsatz', value: 'USD 48,2 Mrd (+6 %)', change: '+6 %', name: '', role: '' },
			{ kind: 'leadership', text: '', quote: 'Sergio Ermotti, Group Chief Executive Officer', label: '', value: '', change: '', name: '', role: '' }
		] }));
		expect(g?.[0].value).toBe('USD 48,2 Mrd');
		expect(g?.[1]).toMatchObject({ name: 'Sergio Ermotti', role: 'Group Chief Executive Officer' });
		expect(parseFacts('nope')).toBeNull();
	});
	it('the brief keeps only known ids, once', () => {
		expect(parseBrief('{"summary":"S.","keep":[3,1,3,99]}', new Set([1, 2, 3]))).toEqual({ summary: 'S.', keep: [3, 1] });
		expect(parseBrief('{"summary":"S."}', new Set([1]))).toBeNull();
	});
	it('the dry-run model quotes the page, so its facts pass the check', async () => {
		const page = 'Der Umsatz stieg auf CHF 4.2 Mrd. und lag damit 3 Prozent über dem Vorjahr. Mehr Text folgt hier.';
		const raw = await reportDryRunLlm(`intro\n\n[page 3]\n${page}`, FACTS_SCHEMA);
		const f = parseFacts(raw)!;
		expect(f[0]).toMatchObject({ kind: 'figure', value: 'CHF 4.2 Mrd.' });
		expect(pageOfQuote(f[0].quote, ['', '', page], [3])).toBe(3);
	});
});

describe('finding the report', () => {
	const o = { company: 'Helvetia Versicherungen', website: 'https://www.helvetia.com', kind: 'annual' as const, year: 2025 };
	it('prefers the PDF on the company’s own domain for the right year', () => {
		const best = bestCandidate(
			[
				{ url: 'https://www.helvetia.com/content/dam/os/corporate/web/documents/financial-reports/2025/helvetia-geschaeftsbericht-2025.pdf', title: 'Geschäftsbericht 2025' },
				{ url: 'https://www.helvetia.com/geschaeftsbericht-2024.pdf', title: 'Geschäftsbericht 2024' },
				{ url: 'https://news.example.ch/helvetia-mit-gewinnsprung', title: 'Helvetia mit Gewinnsprung 2025' },
				{ url: 'https://www.helvetia.com/verguetungsbericht-2025.pdf', title: 'Vergütungsbericht 2025' }
			],
			o
		);
		expect(best?.url).toContain('helvetia-geschaeftsbericht-2025.pdf');
	});
	it('nothing convincing → null', () => {
		expect(bestCandidate([{ url: 'https://news.example.ch/a', title: 'Helvetia sponsert Ski-Weltcup' }], o)).toBeNull();
		expect(scoreCandidate({ url: 'not a url', title: '' }, o)).toBeLessThan(0);
	});
	it('a half-year report is not an annual report', () => {
		expect(scoreCandidate({ url: 'https://helvetia.com/halbjahresbericht-2025.pdf', title: 'Halbjahresbericht 2025' }, o)).toBeLessThan(
			scoreCandidate({ url: 'https://helvetia.com/geschaeftsbericht-2025.pdf', title: 'Geschäftsbericht 2025' }, o)
		);
	});
	it('follows PDF links on an investor page', () => {
		const html = `<a href="/ir/gb-2025.pdf">Geschäftsbericht <b>2025</b></a><a href="/kontakt">Kontakt</a>`;
		expect(pdfLinks(html, 'https://www.helvetia.com/ir')).toEqual([{ url: 'https://www.helvetia.com/ir/gb-2025.pdf', title: 'Geschäftsbericht 2025' }]);
	});
	it('season and year', () => {
		expect(reportsInSeason(new Date('2026-03-10'))).toEqual([{ kind: 'annual', year: 2025 }]);
		expect(reportsInSeason(new Date('2026-08-20'))).toEqual([{ kind: 'interim', year: 2026 }]);
		expect(reportsInSeason(new Date('2026-11-30'))).toEqual([]);
		expect(guessYear('UBS Annual Report 2024', 'annual', new Date('2026-11-30'))).toBe(2024);
		expect(guessYear('report.pdf', 'annual', new Date('2026-11-30'))).toBe(2025);
		expect(guessYear('report.pdf', 'annual', new Date('2026-01-15'))).toBe(2024);
	});
});
