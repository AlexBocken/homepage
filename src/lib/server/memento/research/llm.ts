/**
 * The model's two small jobs, each one call with a JSON schema (Ollama
 * constrains decoding to it, which keeps an 8–9B model reliable):
 *   1. classify + summarise one article for one company
 *   2. one talking point for one person
 * Replies are validated strictly; anything malformed returns null and the
 * item is skipped rather than failing the run. Calls are serialised — one
 * model on an 8 GB GPU.
 */
import { generateWithOllama } from '#lib/server/ai/ollama.ts';

/** A model call: prompt + JSON schema in, raw JSON text out. */
export type Llm = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

export const NEWS_CATEGORIES = ['leadership', 'deal', 'results', 'restructuring', 'project', 'product', 'regulatory', 'event', 'other'] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

let queue: Promise<unknown> = Promise.resolve();
/** Run `fn` after every earlier model call has finished. */
function serial<T>(fn: () => Promise<T>): Promise<T> {
	const run = queue.then(fn, fn);
	queue = run.catch(() => {});
	return run;
}

export function ollamaLlm(model: string, numPredict = 500): Llm {
	return (prompt, schema) =>
		serial(() =>
			generateWithOllama({
				model,
				prompt,
				format: schema,
				think: false,
				keep_alive: '10m',
				options: { temperature: 0.2, num_ctx: 8192, num_predict: numPredict }
			})
		);
}

const langName = (l: 'de' | 'en') => (l === 'de' ? 'German' : 'English');

// ------------------------------------------------------------------ classify

export interface Classified {
	aboutCompany: boolean;
	relevance: number;
	category: NewsCategory;
	summary: string;
	peopleMentioned: string[];
}

const CLASSIFY_SCHEMA = {
	type: 'object',
	properties: {
		aboutCompany: { type: 'boolean' },
		relevance: { type: 'number' },
		category: { type: 'string', enum: [...NEWS_CATEGORIES] },
		summary: { type: 'string' },
		peopleMentioned: { type: 'array', items: { type: 'string' } }
	},
	required: ['aboutCompany', 'relevance', 'category', 'summary', 'peopleMentioned']
};

export function classifyPrompt(a: { company: string; aliases: string[]; title: string; text: string; lang: 'de' | 'en' }): string {
	return [
		`You help a management consultant keep up with a client company: "${a.company}"${a.aliases.length ? ` (also known as ${a.aliases.map((x) => `"${x}"`).join(', ')})` : ''}.`,
		`Read the news article below and answer in JSON:`,
		`- aboutCompany: true only if the article is substantially about ${a.company} (not a passing mention, a namesake or an unrelated company).`,
		`- relevance: 0 to 1, how useful this is before a conversation with people at ${a.company}. High: leadership changes, contracts or tenders, results, restructuring or layoffs, IT, security or transformation programmes, regulation, major incidents. Low: share price noise, adverts, sports sponsorship, listicles.`,
		`- category: one of ${NEWS_CATEGORIES.join(', ')}.`,
		`- summary: two factual sentences in ${langName(a.lang)}. No hype, no speculation beyond the article.`,
		`- peopleMentioned: full names of people mentioned in the article, as written.`,
		``,
		`Title: ${a.title}`,
		`Article:`,
		a.text
	].join('\n');
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function parseClassified(raw: string): Classified | null {
	try {
		const o = JSON.parse(raw) as Record<string, unknown>;
		if (typeof o.aboutCompany !== 'boolean') return null;
		const rel = Number(o.relevance);
		if (!Number.isFinite(rel)) return null;
		const category = NEWS_CATEGORIES.includes(o.category as NewsCategory) ? (o.category as NewsCategory) : 'other';
		const summary = str(o.summary, 600);
		if (o.aboutCompany && !summary) return null;
		const people = Array.isArray(o.peopleMentioned) ? o.peopleMentioned.map((p) => str(p, 120)).filter(Boolean).slice(0, 30) : [];
		return { aboutCompany: o.aboutCompany, relevance: Math.min(1, Math.max(0, rel > 1 ? rel / 10 : rel)), category, summary, peopleMentioned: people };
	} catch {
		return null;
	}
}

export async function classifyArticle(llm: Llm, a: Parameters<typeof classifyPrompt>[0]): Promise<Classified | null> {
	try {
		return parseClassified(await llm(classifyPrompt(a), CLASSIFY_SCHEMA));
	} catch {
		return null;
	}
}

// ------------------------------------------------------------------ talking point

const POINT_SCHEMA = { type: 'object', properties: { point: { type: 'string' } }, required: ['point'] };

export function talkingPointPrompt(p: {
	person: string;
	role: string;
	company: string;
	mentioned: boolean;
	summary: string;
	lastEvent: string;
	lang: 'de' | 'en';
}): string {
	return [
		`Write one short, natural conversation opener (max. 25 words, ${langName(p.lang)}) that a consultant could use with ${p.person}${p.role ? `, ${p.role}` : ''} at ${p.company}.`,
		p.mentioned ? `${p.person} is mentioned in this news:` : `This is news about their company:`,
		p.summary,
		p.lastEvent ? `Their last meeting with the consultant: ${p.lastEvent}.` : '',
		`Be specific to the news, curious rather than flattering, never assume facts beyond it. Reply as JSON {"point": "..."}.`
	]
		.filter(Boolean)
		.join('\n');
}

export async function talkingPoint(llm: Llm, p: Parameters<typeof talkingPointPrompt>[0]): Promise<string | null> {
	try {
		const o = JSON.parse(await llm(talkingPointPrompt(p), POINT_SCHEMA)) as { point?: unknown };
		const s = str(o.point, 400);
		return s || null;
	} catch {
		return null;
	}
}

// ------------------------------------------------------------------ dry run

/**
 * A stand-in model for development (RESEARCH_DRY_RUN=1, or no Ollama in
 * reach): plausible, clearly marked output, no GPU needed.
 */
export const dryRunLlm: Llm = async (prompt, schema) => {
	if ('point' in ((schema.properties as object) ?? {})) return JSON.stringify({ point: '[dry run] Ask how the news affects their team.' });
	const title = /^Title: (.*)$/m.exec(prompt)?.[1] ?? '';
	return JSON.stringify({
		aboutCompany: true,
		relevance: 0.6,
		category: 'other',
		summary: `[dry run] ${title}`.slice(0, 300),
		peopleMentioned: []
	});
};
