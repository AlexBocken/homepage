/**
 * The Memento query language — one grammar for every list (people,
 * companies, projects, events); each list brings its own fields (`schemas.ts`).
 *
 *   stef müller              free words: fuzzy, across everything, all must match
 *   "green scarf"            phrase: these words, in this order
 *   company:roche            one field (fuzzy)
 *   client:"zurich insurance"  quoted value with spaces
 *   #investor  tag:investor  a tag (exact; `tag:inv*` for a prefix)
 *   topic:iam,pam            comma = any of these values
 *   -#recruiter  NOT x       exclude
 *   a OR b   a | b           either
 *   (a OR b) c               grouping
 *   close>=4                 numbers: > >= < <= :
 *   when:2024  met:2023-05   dates (year, month, day, a..b range): overlaps
 *   when>2025-06             after; `<` before
 *   last>6m  last<2w         durations (d w m y) mean "ago"
 *   has:photo  is:overdue    flags
 *
 * Scopes: some fields describe one of several related rows — a person's
 * projects, a project's members, a person's events. Combined with AND they
 * must hold on the same row: `client:sbb topic:iam side:firm` = colleagues who
 * did IAM *at SBB*. A field may also only join a scope when that scope is
 * already in play (`type:meal when:2025` = a meal in 2025, while `when:2025`
 * alone also counts when we met).
 *
 * Field names have German aliases (`kunde:`, `thema:` …) and enum values
 * accept their labels in either language (`side:kunde`).
 */
import { m } from '#lib/js/mementoI18n.ts';
import { overlaps, todayIso, type FuzzyDate } from './fuzzyDate';
import { FIELD_BOOST, fold, tokenScore, tokenize, type Seg, type SearchField } from './text';
import { normalizeTag } from './types';

// ------------------------------------------------------------------ fields

export type FieldKind = 'text' | 'tag' | 'enum' | 'number' | 'date' | 'textdate' | 'flag';

export interface FieldDef {
	key: string;
	aliases: string[];
	kind: FieldKind;
	/** Evaluated on the subject's rows of this scope (e.g. 'project'). */
	scope?: string;
	/** Joins this scope only when an always-scoped field of it is in the same AND group. */
	joins?: string;
	/** Enum / flag values. */
	values?: readonly string[];
	/** i18n prefix for enum value labels. */
	labelPrefix?: string;
	/** Vocabulary list for value suggestions. */
	source?: string;
	/** Names people; the value `me` / `ich` then means me (see `Subject.self`). */
	person?: boolean;
	/** Suggestion templates (comparisons, dates). */
	templates?: string[];
	example: string;
}

/** A list's query language: its fields, quick value suggestions and help examples. */
export interface QuerySchema {
	entity: 'contact' | 'company' | 'project' | 'event';
	fields: FieldDef[];
	/** Fields whose values a bare word may complete to (`orio` → `project:Orion`). */
	quick: string[];
	/** Help rows: example → i18n key of its explanation. */
	examples: [string, string][];
	/** Accepts the user's custom attributes as fields. */
	custom?: boolean;
}

const fieldName = (s: string) => fold(s).trim().replace(/\s+/g, '_');

function fieldIndex(schema: QuerySchema): Map<string, FieldDef> {
	const map = new Map<string, FieldDef>();
	for (const f of schema.fields) for (const n of [f.key, ...f.aliases]) map.set(fieldName(n), f);
	return map;
}
const INDEX_CACHE = new WeakMap<QuerySchema, Map<string, FieldDef>>();
export function lookupField(schema: QuerySchema, name: string): FieldDef | undefined {
	let idx = INDEX_CACHE.get(schema);
	if (!idx) INDEX_CACHE.set(schema, (idx = fieldIndex(schema)));
	return idx.get(fieldName(name));
}

// ------------------------------------------------------------------ AST

export type Op = ':' | '>' | '>=' | '<' | '<=';

export interface TermNode {
	kind: 'term';
	/** null = free text (or a custom attribute, see `custom`). */
	field: FieldDef | null;
	custom?: string;
	op: Op;
	/** Any of these (comma list). */
	values: string[];
	phrase: boolean;
}

export type QNode = { kind: 'and'; items: QNode[] } | { kind: 'or'; items: QNode[] } | { kind: 'not'; item: QNode } | TermNode;

export interface QueryWarning {
	kind: 'unknown_field' | 'bad_value' | 'unbalanced';
	text: string;
}

export interface ParsedQuery {
	root: QNode | null;
	warnings: QueryWarning[];
	/** `is:archived` appears: don't hide archived records. */
	wantsArchived: boolean;
	/** `is:stub` appears: don't hide placeholders. */
	wantsStubs: boolean;
}

// ------------------------------------------------------------------ lexer

export interface Tok {
	t: 'word' | '(' | ')' | 'or' | 'not';
	text: string;
	start: number;
	end: number;
}

const OR_WORDS = new Set(['OR', 'ODER', '||']);
const AND_WORDS = new Set(['AND', 'UND', '&&']);
const NOT_WORDS = new Set(['NOT', 'NICHT']);

/** Split a query into tokens, keeping quoted runs (also `field:"a b"`) whole. */
export function lex(q: string): Tok[] {
	const out: Tok[] = [];
	let i = 0;
	while (i < q.length) {
		const ch = q[i];
		if (/\s/.test(ch)) {
			i++;
			continue;
		}
		if (ch === '(' || ch === ')') {
			out.push({ t: ch, text: ch, start: i, end: i + 1 });
			i++;
			continue;
		}
		if (ch === '|') {
			const n = q[i + 1] === '|' ? 2 : 1;
			out.push({ t: 'or', text: q.slice(i, i + n), start: i, end: i + n });
			i += n;
			continue;
		}
		const start = i;
		let inQuote = false;
		while (i < q.length) {
			const c = q[i];
			if (c === '"') inQuote = !inQuote;
			else if (!inQuote && (/\s/.test(c) || c === '(' || c === ')' || c === '|')) break;
			i++;
		}
		let text = q.slice(start, i);
		let s = start;
		if (text.length > 1 && text[0] === '-') {
			out.push({ t: 'not', text: '-', start, end: start + 1 });
			text = text.slice(1);
			s++;
		} else if (text === '-') continue;
		if (OR_WORDS.has(text)) out.push({ t: 'or', text, start: s, end: i });
		else if (NOT_WORDS.has(text)) out.push({ t: 'not', text, start: s, end: i });
		else if (!AND_WORDS.has(text)) out.push({ t: 'word', text, start: s, end: i });
	}
	return out;
}

// ------------------------------------------------------------------ parser

export const TERM_RE = /^([\p{L}\p{N}_]+)(:>=|:<=|:>|:<|:=|>=|<=|:|>|<|=)(.*)$/su;

function unquote(v: string): { value: string; quoted: boolean } {
	const t = v.trim();
	if (t.startsWith('"')) return { value: t.replace(/^"|"$/g, ''), quoted: true };
	return { value: t, quoted: false };
}

/**
 * Parse a query against a list's schema. `customSlugs` are the user's own
 * attribute names (as `attrSlug(label)`), usable as fields where the schema
 * allows; anything else unknown before a colon is reported and searched as
 * plain text.
 */
export function parseQuery(q: string, schema: QuerySchema, customSlugs: string[] = []): ParsedQuery {
	const toks = lex(q);
	const warnings: QueryWarning[] = [];
	let pos = 0;
	let wantsArchived = false;
	let wantsStubs = false;
	const customs = new Set(schema.custom ? customSlugs : []);
	const tagField = lookupField(schema, 'tag');

	function term(text: string): TermNode | null {
		if (text.startsWith('#') && tagField) {
			const v = text.slice(1);
			return v ? { kind: 'term', field: tagField, op: ':', values: v.split(',').filter(Boolean), phrase: false } : null;
		}
		const mt = TERM_RE.exec(text);
		if (mt) {
			const def = lookupField(schema, mt[1]);
			const name = fieldName(mt[1]);
			const custom = !def && customs.has(name) ? name : undefined;
			if (def || custom) {
				// `close:>=3` and `close>=3` are the same; `=` is `:`.
				let op = mt[2];
				if (op.length > 1 && op[0] === ':') op = op.slice(1);
				const norm = (op === '=' ? ':' : op) as Op;
				const { value, quoted } = unquote(mt[3]);
				if (!value) return null; // still typing
				const values = quoted ? [value] : value.split(',').map((v) => v.trim()).filter(Boolean);
				if (def?.kind === 'flag') {
					for (const v of values) {
						if (!def.values!.includes(fold(v).trim())) warnings.push({ kind: 'bad_value', text: `${mt[1]}:${v}` });
					}
					if (def.key === 'is' && values.some((v) => fold(v).trim() === 'archived')) wantsArchived = true;
					if (def.key === 'is' && values.some((v) => fold(v).trim() === 'stub')) wantsStubs = true;
				}
				return { kind: 'term', field: def ?? null, custom, op: norm, values, phrase: quoted };
			}
			warnings.push({ kind: 'unknown_field', text: mt[1] });
		}
		const { value, quoted } = unquote(text);
		if (!value) return null;
		return { kind: 'term', field: null, op: ':', values: [value], phrase: quoted };
	}

	function parseOr(): QNode | null {
		const items: QNode[] = [];
		const first = parseAnd();
		if (first) items.push(first);
		while (pos < toks.length && toks[pos].t === 'or') {
			pos++;
			const next = parseAnd();
			if (next) items.push(next);
		}
		return items.length === 0 ? null : items.length === 1 ? items[0] : { kind: 'or', items };
	}

	function parseAnd(): QNode | null {
		const items: QNode[] = [];
		while (pos < toks.length && toks[pos].t !== 'or' && toks[pos].t !== ')') {
			const n = parseUnary();
			if (n) items.push(n);
		}
		return items.length === 0 ? null : items.length === 1 ? items[0] : { kind: 'and', items };
	}

	function parseUnary(): QNode | null {
		const tk = toks[pos++];
		if (tk.t === 'not') {
			if (pos >= toks.length) return null;
			const inner = parseUnary();
			return inner ? { kind: 'not', item: inner } : null;
		}
		if (tk.t === '(') {
			const inner = parseOr();
			if (toks[pos]?.t === ')') pos++;
			else warnings.push({ kind: 'unbalanced', text: '(' });
			return inner;
		}
		if (tk.t === ')') return null;
		return term(tk.text);
	}

	const parts: QNode[] = [];
	while (pos < toks.length) {
		const n = parseOr();
		if (n) parts.push(n);
		if (toks[pos]?.t === ')') {
			warnings.push({ kind: 'unbalanced', text: ')' });
			pos++;
		}
	}
	const root = parts.length === 0 ? null : parts.length === 1 ? parts[0] : { kind: 'and' as const, items: parts };
	return { root, warnings, wantsArchived, wantsStubs };
}

// ------------------------------------------------------------------ dates

export interface Period {
	start: string;
	end: string;
}

interface DateValue extends Period {
	/** A duration ("6m"): a point in the past; > means longer ago. */
	ago: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const lastDay = (y: number, mo: number) => new Date(Date.UTC(y, mo, 0)).getUTCDate();

function period(v: string): Period | null {
	let mt = /^(\d{4})$/.exec(v);
	if (mt) return { start: `${mt[1]}-01-01`, end: `${mt[1]}-12-31` };
	mt = /^(\d{4})-(\d{1,2})$/.exec(v);
	if (mt) {
		const y = +mt[1];
		const mo = +mt[2];
		if (mo < 1 || mo > 12) return null;
		return { start: `${y}-${pad(mo)}-01`, end: `${y}-${pad(mo)}-${pad(lastDay(y, mo))}` };
	}
	mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
	if (mt) {
		const day = `${mt[1]}-${pad(+mt[2])}-${pad(+mt[3])}`;
		return { start: day, end: day };
	}
	return null;
}

export function parseDateValue(raw: string, now = new Date()): DateValue | null {
	const v = raw.trim().toLowerCase();
	if (v === 'today' || v === 'heute') {
		const d = todayIso();
		return { start: d, end: d, ago: false };
	}
	const dur = /^(\d+)\s*(d|t|w|m|mo|y|j)$/.exec(v);
	if (dur) {
		const n = +dur[1];
		const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
		const u = dur[2];
		if (u === 'd' || u === 't') d.setUTCDate(d.getUTCDate() - n);
		else if (u === 'w') d.setUTCDate(d.getUTCDate() - 7 * n);
		else if (u === 'm' || u === 'mo') d.setUTCMonth(d.getUTCMonth() - n);
		else d.setUTCFullYear(d.getUTCFullYear() - n);
		const iso = isoOf(d);
		return { start: iso, end: iso, ago: true };
	}
	const range = v.split('..');
	if (range.length === 2) {
		const a = range[0] ? period(range[0]) : { start: '0000-01-01', end: '0000-01-01' };
		const b = range[1] ? period(range[1]) : { start: '9999-12-31', end: '9999-12-31' };
		return a && b ? { start: a.start, end: b.end, ago: false } : null;
	}
	const p = period(v);
	return p ? { ...p, ago: false } : null;
}

/** Does a (fuzzy) period satisfy `op value`? */
function dateOk(p: Period, op: Op, v: DateValue): boolean {
	if (v.ago) {
		// "last>6m": longer ago than the point; "<6m" / ":6m": since then.
		if (op === '>' || op === '>=') return p.end < v.start;
		return p.end >= v.start;
	}
	switch (op) {
		case ':':
			return overlaps(p as FuzzyDate, v.start, v.end);
		case '>':
			return p.end > v.end;
		case '>=':
			return p.end >= v.start;
		case '<':
			return p.start < v.start;
		case '<=':
			return p.start <= v.end;
	}
}

// ------------------------------------------------------------------ subjects

/**
 * Anything a query can be run against: per-field text, tags, enum values,
 * numbers and dates, flags, and rows of related things (scopes).
 */
export interface Subject {
	/** Everything, for free words. */
	all: Seg[];
	text?: Record<string, Seg[] | undefined>;
	tags?: Record<string, string[] | undefined>;
	enums?: Record<string, string[] | undefined>;
	nums?: Record<string, number | null | undefined>;
	dates?: Record<string, Period[] | undefined>;
	/** One day per field, null = never (e.g. last contact). */
	days?: Record<string, string | null | undefined>;
	/** `has:photo` → flag('has', 'photo'). */
	flag?: (key: string, value: string, now: Date) => boolean;
	scopes?: Record<string, Subject[] | undefined>;
	/** This subject (or row) is me: `member:me`, `with:me`. */
	self?: boolean;
}

const ME = new Set(['me', 'ich', 'mich', 'myself']);
/** Whether a typed value means "me". */
export const isMe = (v: string) => ME.has(v.trim().toLowerCase());

// ------------------------------------------------------------------ evaluation

interface Res {
	score: number;
	seg: Seg | null;
	tok: string;
}

const HIT: Res = { score: 1, seg: null, tok: '' };

function better(a: Res | null, b: Res | null): Res | null {
	if (!a) return b;
	if (!b) return a;
	return b.score > a.score ? b : a;
}

/** Text value against segments: phrase, prefix (`abc*`) or fuzzy tokens (all must match). */
function matchText(segs: Seg[] | undefined, value: string, phrase: boolean): Res | null {
	if (!segs?.length) return null;
	if (phrase) {
		const needle = fold(value).trim();
		if (!needle) return null;
		let best: Res | null = null;
		for (const s of segs) {
			if (s.folded.includes(needle)) {
				best = better(best, { score: FIELD_BOOST[s.field] * needle.split(' ').length, seg: s, tok: needle.split(' ')[0] });
			}
		}
		return best;
	}
	const prefix = value.endsWith('*');
	const qTokens = tokenize(prefix ? value.slice(0, -1) : value);
	if (!qTokens.length) return null;
	let total = 0;
	let bestSeg: Seg | null = null;
	let bestTok = '';
	let bestS = 0;
	for (const q of qTokens) {
		let tokBest = 0;
		let tokSeg: Seg | null = null;
		for (const s of segs) {
			for (const t of s.tokens) {
				const sc = (prefix ? (t.startsWith(q) ? 0.8 : 0) : tokenScore(q, t)) * FIELD_BOOST[s.field];
				if (sc > tokBest) {
					tokBest = sc;
					tokSeg = s;
				}
			}
		}
		if (!tokBest) return null;
		total += tokBest;
		if (tokBest > bestS) {
			bestS = tokBest;
			bestSeg = tokSeg;
			bestTok = q;
		}
	}
	return { score: total, seg: bestSeg, tok: bestTok };
}

function tagOk(tags: string[] | undefined, value: string): boolean {
	if (!tags?.length) return false;
	if (value.endsWith('*')) {
		const p = normalizeTag(value.slice(0, -1));
		return tags.some((t) => t.startsWith(p));
	}
	return tags.includes(normalizeTag(value));
}

/** Canonical enum values a typed value stands for (key or label, either language, prefix ok). */
function enumMatches(def: FieldDef, value: string): string[] {
	const v = fold(value).trim();
	if (!v) return [];
	return (def.values ?? []).filter((key) => {
		if (fold(key) === v || (v.length >= 2 && fold(key).startsWith(v))) return true;
		for (const t of [m.de, m.en]) {
			const label = (t as Record<string, string>)[`${def.labelPrefix}${key}`];
			if (label && (fold(label) === v || (v.length >= 2 && fold(label).startsWith(v)))) return true;
		}
		return false;
	});
}

function numOk(n: number, op: Op, raw: string): boolean {
	const v = Number(raw);
	if (!Number.isFinite(v)) return false;
	switch (op) {
		case ':':
			return n === v;
		case '>':
			return n > v;
		case '>=':
			return n >= v;
		case '<':
			return n < v;
		case '<=':
			return n <= v;
	}
}

/** One value of a term against one subject, ignoring scopes. */
function valueOn(s: Subject, term: TermNode, v: string, now: Date): Res | null {
	const def = term.field!;
	const key = def.key;
	if (def.person && !term.phrase && isMe(v)) return s.self ? HIT : null;
	switch (def.kind) {
		case 'text':
			return matchText(s.text?.[key], v, term.phrase);
		case 'tag':
			return tagOk(s.tags?.[key], v) ? { score: 3, seg: null, tok: '' } : null;
		case 'enum': {
			const keys = enumMatches(def, v);
			return (s.enums?.[key] ?? []).some((x) => keys.includes(x)) ? HIT : null;
		}
		case 'number': {
			const n = s.nums?.[key];
			return n !== undefined && numOk(n ?? 0, term.op, v) ? HIT : null;
		}
		case 'date':
		case 'textdate': {
			const dv = term.phrase ? null : parseDateValue(v, now);
			if (def.kind === 'textdate' && !dv && term.op === ':') return matchText(s.text?.[key], v, term.phrase);
			if (!dv) return null;
			if (s.days && key in s.days) {
				const day = s.days[key];
				// Never counts as "long ago" / "before anything".
				if (!day) return (dv.ago && (term.op === '>' || term.op === '>=')) || (!dv.ago && term.op.startsWith('<')) ? HIT : null;
				return dateOk({ start: day, end: day }, term.op, dv) ? HIT : null;
			}
			return (s.dates?.[key] ?? []).some((p) => dateOk(p, term.op, dv)) ? HIT : null;
		}
		case 'flag':
			return s.flag?.(key, fold(v).trim(), now) ? HIT : null;
	}
}

/** A term on one subject (any of its values), ignoring scopes. */
function termOn(s: Subject, term: TermNode, now: Date): Res | null {
	let best: Res | null = null;
	for (const v of term.values) best = better(best, valueOn(s, term, v, now));
	return best;
}

/** Several terms that must all hold on one and the same row of a scope. */
function sameRow(rows: Subject[] | undefined, terms: TermNode[], now: Date): Res | null {
	let best: Res | null = null;
	for (const row of rows ?? []) {
		let total = 0;
		let seg: Seg | null = null;
		let tok = '';
		let ok = true;
		for (const term of terms) {
			const r = termOn(row, term, now);
			if (!r) {
				ok = false;
				break;
			}
			total += r.score;
			if (r.seg && !seg) {
				seg = r.seg;
				tok = r.tok;
			}
		}
		if (ok) best = better(best, { score: total, seg, tok });
	}
	return best;
}

interface Ctx {
	s: Subject;
	now: Date;
}

function evalTerm(ctx: Ctx, term: TermNode): Res | null {
	if (!term.field) {
		if (term.custom) {
			let best: Res | null = null;
			for (const v of term.values) best = better(best, matchText(ctx.s.text?.[`custom:${term.custom}`], v, term.phrase));
			return best;
		}
		return matchText(ctx.s.all, term.values[0], term.phrase);
	}
	if (term.field.scope) return sameRow(ctx.s.scopes?.[term.field.scope], [term], ctx.now);
	return termOn(ctx.s, term, ctx.now);
}

function evalNode(ctx: Ctx, node: QNode): Res | null {
	switch (node.kind) {
		case 'term':
			return evalTerm(ctx, node);
		case 'not':
			return evalNode(ctx, node.item) ? null : { score: 0, seg: null, tok: '' };
		case 'or': {
			let best: Res | null = null;
			for (const it of node.items) best = better(best, evalNode(ctx, it));
			return best;
		}
		case 'and': {
			// Group scoped terms by scope; they must hold on one shared row.
			const terms = node.items.filter((n): n is TermNode => n.kind === 'term' && !!n.field);
			const active = new Set(terms.map((t) => t.field!.scope).filter((x): x is string => !!x));
			const groups = new Map<string, TermNode[]>();
			for (const t of terms) {
				const scope = t.field!.scope ?? (t.field!.joins && active.has(t.field!.joins) ? t.field!.joins : undefined);
				if (scope) groups.set(scope, [...(groups.get(scope) ?? []), t]);
			}
			const grouped = new Set([...groups.values()].flat());
			let total = 0;
			let seg: Seg | null = null;
			let tok = '';
			let segScore = 0;
			const take = (r: Res) => {
				total += r.score;
				if (r.seg && r.seg.field !== 'name' && r.score > segScore) {
					seg = r.seg;
					tok = r.tok;
					segScore = r.score;
				}
			};
			for (const [scope, ts] of groups) {
				const r = sameRow(ctx.s.scopes?.[scope], ts, ctx.now);
				if (!r) return null;
				take(r);
			}
			for (const it of node.items) {
				if (grouped.has(it as TermNode)) continue;
				const r = evalNode(ctx, it);
				if (!r) return null;
				take(r);
			}
			return { score: total, seg, tok };
		}
	}
}

function snippetFor(seg: Seg, token: string): string {
	if (seg.text.length <= 90) return seg.text;
	const idx = seg.folded.indexOf(token);
	const from = Math.max(0, idx - 35);
	const to = Math.min(seg.text.length, (idx < 0 ? 0 : idx) + 55);
	return (from > 0 ? '…' : '') + seg.text.slice(from, to).trim() + (to < seg.text.length ? '…' : '');
}

export interface Match {
	score: number;
	/** Why it matched: the best non-name segment, trimmed around the match. */
	snippet: { field: SearchField; text: string } | null;
}

/** Match one subject; null if the query rules it out. */
export function evaluate(subject: Subject, parsed: ParsedQuery, now = new Date()): Match | null {
	if (!parsed.root) return { score: 0, snippet: null };
	const r = evalNode({ s: subject, now }, parsed.root);
	if (!r) return null;
	const seg = r.seg && r.seg.field !== 'name' ? r.seg : null;
	return { score: r.score, snippet: seg ? { field: seg.field, text: snippetFor(seg, r.tok) } : null };
}

/** Run a query over subjects: matches, best first, ties in input order. */
export function rank<T extends Subject>(items: T[], parsed: ParsedQuery, now = new Date()): { item: T; match: Match }[] {
	const out: { item: T; match: Match; i: number }[] = [];
	items.forEach((item, i) => {
		const match = evaluate(item, parsed, now);
		if (match) out.push({ item, match, i });
	});
	return out.sort((a, b) => b.match.score - a.match.score || a.i - b.i);
}

// ------------------------------------------------------------------ autocomplete

/** Value lists for suggestions, by `FieldDef.source`, plus custom attributes and logos. */
export interface Vocab {
	lists: Record<string, string[]>;
	custom: { slug: string; label: string; options: string[] }[];
	/** Company name → its logos. */
	marks?: Record<string, { icon: string; iconDark: string }>;
}

export interface Suggestion {
	/** What the token becomes. */
	insert: string;
	label: string;
	/** Short explanation (field description, enum label …). */
	detail: string;
	kind: 'field' | 'value' | 'tag';
	/** Keep the list open after accepting (a field name awaits its value). */
	more: boolean;
	/** A company name, when the value is one (for its logo). */
	company?: string;
}

export interface SuggestResult {
	from: number;
	to: number;
	items: Suggestion[];
}

const quoteIfNeeded = (v: string) => (/[\s,()"|]/.test(v) ? `"${v.replace(/"/g, '')}"` : v);
const COMPANY_SOURCES = new Set(['companies', 'clients']);
const TAG_KINDS = new Set<FieldKind>(['tag']);

/**
 * Suggestions for the token under the caret: field names while typing a
 * bare word, values once a field and its operator are there.
 */
export function suggest(
	q: string,
	caret: number,
	schema: QuerySchema,
	vocab: Vocab,
	describe: (key: string) => string,
	enumLabel: (def: FieldDef, value: string) => string,
	limit = 8
): SuggestResult {
	const tok = lex(q).find((tk) => tk.t === 'word' && tk.start <= caret && caret <= tk.end);
	const from = tok ? tok.start : caret;
	const to = tok ? tok.end : caret;
	const text = tok ? q.slice(tok.start, caret) : '';
	const none: SuggestResult = { from, to, items: [] };
	const customs = schema.custom ? vocab.custom : [];
	const tagField = lookupField(schema, 'tag');

	const rankBy = (cands: string[], partial: string) => {
		const p = fold(partial).trim();
		const starts: string[] = [];
		const contains: string[] = [];
		for (const c of cands) {
			const f = fold(c);
			if (!p || f.startsWith(p)) starts.push(c);
			else if (f.includes(p)) contains.push(c);
		}
		return [...starts, ...contains];
	};

	if (text.startsWith('#') && tagField) {
		return {
			from,
			to,
			items: rankBy(vocab.lists[tagField.source ?? ''] ?? [], text.slice(1))
				.slice(0, limit)
				.map((tg) => ({ insert: `#${quoteIfNeeded(tg)} `, label: `#${tg}`, detail: '', kind: 'tag', more: false }))
		};
	}

	const mt = TERM_RE.exec(text);
	if (mt) {
		const def = lookupField(schema, mt[1]);
		const custom = customs.find((x) => x.slug === fieldName(mt[1]));
		if (!def && !custom) return none;
		let valuePart = mt[3];
		let head = text.slice(0, text.length - valuePart.length);
		const comma = valuePart.lastIndexOf(',');
		if (comma >= 0 && !valuePart.startsWith('"')) {
			head += valuePart.slice(0, comma + 1);
			valuePart = valuePart.slice(comma + 1);
		}
		const partial = valuePart.replace(/^"/, '');
		let cands: { value: string; detail: string }[];
		if (custom) cands = custom.options.map((o) => ({ value: o, detail: custom.label }));
		else if (def!.source) cands = [...(def!.person ? ['me'] : []), ...(vocab.lists[def!.source] ?? [])].map((value) => ({ value, detail: '' }));
		else if (def!.templates) cands = def!.templates.map((value) => ({ value, detail: '' }));
		else if (def!.values) cands = def!.values.map((value) => ({ value, detail: def!.labelPrefix ? enumLabel(def!, value) : '' }));
		else cands = [];
		const opInText = mt[2] !== ':';
		const items = rankBy(
			cands.map((c) => c.value),
			partial
		)
			.slice(0, limit)
			.map((value): Suggestion => {
				const c = cands.find((x) => x.value === value)!;
				const op = /^[<>]/.test(value) && !opInText ? head.replace(/:$/, '') : head;
				return {
					insert: `${op}${quoteIfNeeded(value)} `,
					label: value,
					detail: c.detail,
					kind: def && TAG_KINDS.has(def.kind) ? 'tag' : 'value',
					more: false,
					company: def?.source && COMPANY_SOURCES.has(def.source) ? value : undefined
				};
			});
		return { from, to, items };
	}

	// A bare word: field names first, then values that would make good terms.
	const neg = text.startsWith('-') ? '-' : '';
	const word = neg ? text.slice(1) : text;
	const w = fieldName(word);
	if (!w && q.trim()) return none;
	const isTag = (f: FieldDef) => f === tagField;
	const fieldItems: Suggestion[] = [];
	for (const f of schema.fields) {
		if (!w || f.key.startsWith(w) || f.aliases.some((a) => fieldName(a).startsWith(w))) {
			fieldItems.push({
				insert: `${neg}${isTag(f) ? '#' : `${f.key}:`}`,
				label: isTag(f) ? '#' : `${f.key}:`,
				detail: describe(f.key),
				kind: 'field',
				more: true
			});
		}
	}
	for (const cu of customs) {
		if (!w || cu.slug.startsWith(w)) fieldItems.push({ insert: `${neg}${cu.slug}:`, label: `${cu.slug}:`, detail: cu.label, kind: 'field', more: true });
	}
	if (!w) return { from, to, items: fieldItems.slice(0, limit) };
	const valueItems: Suggestion[] = [];
	const needle = fold(word).trim();
	for (const key of schema.quick) {
		const f = lookupField(schema, key);
		if (!f?.source) continue;
		for (const v of rankBy(vocab.lists[f.source] ?? [], word).filter((x) => fold(x).includes(needle))) {
			valueItems.push({
				insert: `${neg}${isTag(f) ? '#' : `${f.key}:`}${quoteIfNeeded(v)} `,
				label: isTag(f) ? `#${v}` : `${f.key}:${v}`,
				detail: describe(f.key),
				kind: TAG_KINDS.has(f.kind) ? 'tag' : 'value',
				more: false,
				company: COMPANY_SOURCES.has(f.source) ? v : undefined
			});
		}
	}
	return { from, to, items: [...fieldItems.slice(0, 3), ...valueItems].slice(0, limit) };
}
