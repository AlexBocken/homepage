/**
 * The model's jobs on a report, each one call with a JSON schema:
 *   1. per section: pull out facts, each with a verbatim quote (checked in code)
 *   2. once: a three-sentence summary and which facts matter most (by id)
 *   3. per person: one talking point
 * The reduce step only picks among checked facts, so nothing it writes can
 * smuggle in a number that isn't in the report.
 */
import { REPORT_FACT_KINDS, type ReportFactKind, type ReportKind } from '#lib/memento/types.ts';
import type { Llm } from './llm';

const langName = (l: 'de' | 'en') => (l === 'de' ? 'German' : 'English');
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export interface RawFact {
	kind: ReportFactKind;
	text: string;
	quote: string;
	label: string;
	value: string;
	change: string;
	name: string;
	role: string;
}

export const FACTS_SCHEMA = {
	type: 'object',
	properties: {
		facts: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					kind: { type: 'string', enum: [...REPORT_FACT_KINDS] },
					text: { type: 'string' },
					quote: { type: 'string' },
					label: { type: 'string' },
					value: { type: 'string' },
					change: { type: 'string' },
					name: { type: 'string' },
					role: { type: 'string' }
				},
				// All required: with optional fields the model tends to leave out name/value.
				required: ['kind', 'text', 'quote', 'label', 'value', 'change', 'name', 'role']
			}
		}
	},
	required: ['facts']
};

export function factsPrompt(a: { company: string; kind: ReportKind; year: number; topics: string[]; text: string; lang: 'de' | 'en' }): string {
	const doc = a.kind === 'annual' ? `annual report ${a.year}` : `half-year report ${a.year}`;
	return [
		`You help a management consultant prepare for meetings at ${a.company}. Below are pages of its ${doc}.`,
		`List the facts from these pages that are worth knowing before a conversation there (at most 8). Key-figure overviews, letters to shareholders, strategy, outlook and board pages nearly always hold several; only return an empty list for pages without substance. Each fact:`,
		`- kind: figure (a key figure), strategy (a goal, priority or programme), outlook (what they expect next), relevant (IT, digitalisation, cyber security, identity and access, data, AI, cloud, transformation${a.topics.length ? `, or: ${a.topics.join(', ')}` : ''}), risk (a named risk or challenge), leadership (a person on the board or executive board).`,
		`- text: one short sentence in ${langName(a.lang)}.`,
		`- quote: 6 to 20 words copied exactly, character for character, from the page that supports the fact (in the page's language).`,
		`- figure: label in ${langName(a.lang)} using the report's own term (e.g. "${a.lang === 'de' ? 'Betriebsertrag' : 'Operating income'}"), value as written with its unit (e.g. "CHF 11.1 bn"), change against the year before in a few characters if the page states it (e.g. "+6 %"). One fact per figure (revenue, profit, employees, …).`,
		`- leadership: name and role exactly as written, one fact per person.`,
		`- relevant only when the fact is about one of those subjects; general management talk is strategy at most.`,
		`- Fields that don't apply to the kind are "".`,
		`Skip accounting policies, legal boilerplate, table headers and anything not stated on these pages. If nothing qualifies, return an empty list.`,
		``,
		a.text
	].join('\n');
}

export function parseFacts(raw: string): RawFact[] | null {
	try {
		const o = JSON.parse(raw) as { facts?: unknown };
		if (!Array.isArray(o.facts)) return null;
		return o.facts
			.map((f) => f as Record<string, unknown>)
			.filter((f) => REPORT_FACT_KINDS.includes(f.kind as ReportFactKind))
			.map((f) => ({
				kind: f.kind as ReportFactKind,
				text: str(f.text, 400),
				quote: str(f.quote, 400),
				label: str(f.label, 80),
				value: str(f.value, 60),
				change: str(f.change, 60),
				name: str(f.name, 100),
				role: str(f.role, 140)
			}))
			.map((f) => {
				// A board member without name/role: take them from a "Name, Role" quote.
				if (f.kind !== 'leadership' || f.name) return f;
				const m = /^([\p{Lu}][\p{L}'.-]+(?: [\p{Lu}][\p{L}'.-]+){1,3})\s*[,–—-]\s*(.+)$/u.exec(f.quote);
				return m ? { ...f, name: m[1], role: f.role || m[2] } : f;
			})
			// "USD 48,2 Mrd (+6 %)" with change "+6 %": the change once is enough.
			.map((f) => (f.change ? { ...f, value: f.value.replace(/\s*\([^)]*\)\s*$/, '') } : f))
			.filter((f) => f.quote && (f.text || f.kind === 'leadership'))
			.slice(0, 12);
	} catch {
		return null;
	}
}

export async function extractFacts(llm: Llm, a: Parameters<typeof factsPrompt>[0]): Promise<RawFact[] | null> {
	try {
		return parseFacts(await llm(factsPrompt(a), FACTS_SCHEMA));
	} catch {
		return null;
	}
}

// ------------------------------------------------------------------ reduce

const BRIEF_SCHEMA = {
	type: 'object',
	properties: { summary: { type: 'string' }, keep: { type: 'array', items: { type: 'integer' } } },
	required: ['summary', 'keep']
};

export function briefPrompt(a: { company: string; kind: ReportKind; year: number; facts: { id: number; kind: string; text: string }[]; lang: 'de' | 'en' }): string {
	const doc = a.kind === 'annual' ? `annual report ${a.year}` : `half-year report ${a.year}`;
	return [
		`These facts were taken from the ${doc} of ${a.company}:`,
		...a.facts.map((f) => `${f.id}. [${f.kind}] ${f.text}`),
		``,
		`Answer in JSON:`,
		`- summary: three short sentences in ${langName(a.lang)} on how ${a.company} is doing and where it is heading, using only these facts. Keep each figure's own term (revenue is not profit) and don't combine numbers.`,
		`- keep: the ids of the facts most worth knowing before a meeting there, most important first (at most 6 figures, 5 strategy, 3 outlook, 5 relevant, 3 risk). Leave out repeats.`
	].join('\n');
}

export function parseBrief(raw: string, ids: Set<number>): { summary: string; keep: number[] } | null {
	try {
		const o = JSON.parse(raw) as Record<string, unknown>;
		if (!Array.isArray(o.keep)) return null;
		const keep = o.keep.map(Number).filter((n, i, a) => ids.has(n) && a.indexOf(n) === i);
		return { summary: str(o.summary, 900), keep };
	} catch {
		return null;
	}
}

export async function brief(llm: Llm, a: Parameters<typeof briefPrompt>[0]): Promise<{ summary: string; keep: number[] } | null> {
	try {
		return parseBrief(await llm(briefPrompt(a), BRIEF_SCHEMA), new Set(a.facts.map((f) => f.id)));
	} catch {
		return null;
	}
}

// ------------------------------------------------------------------ talking point

const POINT_SCHEMA = { type: 'object', properties: { point: { type: 'string' } }, required: ['point'] };

export function reportPointPrompt(p: { person: string; role: string; company: string; listedAs: string; summary: string; facts: string[]; lang: 'de' | 'en' }): string {
	return [
		`Write one short, natural conversation opener (max. 25 words, ${langName(p.lang)}) that a consultant could use with ${p.person}${p.role ? `, ${p.role}` : ''} at ${p.company}, based on the company's latest report.`,
		p.listedAs ? `The report lists ${p.person} as: ${p.listedAs}.` : '',
		`Summary: ${p.summary}`,
		...p.facts.map((f) => `- ${f}`),
		`Pick what is closest to their role. Be specific, curious rather than flattering, never assume facts beyond these. Reply as JSON {"point": "..."}.`
	]
		.filter(Boolean)
		.join('\n');
}

export async function reportPoint(llm: Llm, p: Parameters<typeof reportPointPrompt>[0]): Promise<string | null> {
	try {
		const o = JSON.parse(await llm(reportPointPrompt(p), POINT_SCHEMA)) as { point?: unknown };
		return str(o.point, 400) || null;
	} catch {
		return null;
	}
}

// ------------------------------------------------------------------ dry run

/**
 * Stand-in model for reports (RESEARCH_DRY_RUN=1): quotes the first sentence
 * of each page so the quote check passes, keeps everything.
 */
export const reportDryRunLlm: Llm = async (prompt, schema) => {
	const props = (schema.properties as Record<string, unknown>) ?? {};
	if ('point' in props) return JSON.stringify({ point: '[dry run] Ask what the report’s priorities mean for their team.' });
	if ('keep' in props) {
		const ids = [...prompt.matchAll(/^(\d+)\. \[/gm)].map((m) => Number(m[1]));
		return JSON.stringify({ summary: '[dry run] A summary of the report would go here.', keep: ids });
	}
	const facts: Record<string, string>[] = [];
	for (const body of prompt.split(/^\[page \d+\]\n/m).slice(1)) {
		const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
		for (const l of lines) {
			const lead = /^(.+?) – (.+)$/.exec(l);
			if (lead) facts.push({ kind: 'leadership', text: '', quote: l, name: lead[1], role: lead[2] });
		}
		const sentence = /\S[\s\S]{19,}?[.!?](?=\s+[A-ZÄÖÜ]|\s*$)/.exec(lines.filter((l) => !l.includes(' – ')).join(' '))?.[0].trim();
		if (!sentence) continue;
		const fig = /(Umsatz|Revenue)\D*?((?:CHF |EUR |USD )?[\d.,]+ ?(?:Mio\.|Mrd\.|bn|m)?)/i.exec(sentence);
		if (fig) facts.push({ kind: 'figure', text: `[dry run] ${sentence}`, quote: sentence, label: fig[1], value: fig[2].trim(), change: '' });
		else facts.push({ kind: /ausblick|outlook/i.test(body) ? 'outlook' : /digital|cyber|identit/i.test(body) ? 'relevant' : 'strategy', text: `[dry run] ${sentence}`, quote: sentence });
	}
	return JSON.stringify({ facts });
};
