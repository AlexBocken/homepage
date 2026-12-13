/**
 * Client-side Memento search over the user's own index payload (a few
 * thousand records at most, so no server round-trip).
 *
 * The text box speaks a small query language (see `query.ts`): free words are
 * matched fuzzily across everything, `field:value` targets one field, plus
 * phrases, exclusion, OR, grouping, comparisons and dates. The filter rail
 * adds structured facets on top; both must hold.
 */
import { overlaps, type FuzzyDate } from './fuzzyDate';
import { segment, type SearchField } from './text';
import { evaluate, parseQuery, type ParsedQuery, type Subject } from './query';
import { CONTACT_SCHEMA, collector, contactFlag, eventRow, relations, seg } from './schemas';
import { currentJobsAt, orgNames } from './org';
import { contactName, type ContactDTO, type MementoIndex } from './types';

/** Read-only query params — what `page.url.searchParams` is typed as in SvelteKit 3. */
type ReadonlyParams = Omit<URLSearchParams, 'set' | 'append' | 'delete' | 'sort'>;

export { editDistance, fold, tokenize, tokenScore, FIELD_BOOST, type SearchField, type Seg } from './text';

// ------------------------------------------------------------------ docs

/** One of the contact's projects: a query row, plus what the filter rail needs. */
export interface ProjectRow extends Subject {
	id: string;
	clientId: string | null;
	topics: string[];
	side: string;
	meInvolved: boolean;
}

/** A contact as a query subject (see `query.ts`), plus what the filter rail needs. */
export interface SearchDoc extends Subject {
	contact: ContactDTO;
	/** Dates of this contact's events, with event type. */
	eventDates: { date: FuzzyDate | null; type: string }[];
	metDate: FuzzyDate | null;
	companyIds: { id: string; current: boolean }[];
	projects: ProjectRow[];
}

/** `"Dietary needs"` → `dietary_needs`: how a custom attribute is named in a query. */
export function attrSlug(label: string): string {
	return segment(label).tokens.join('_');
}

export function buildDocs(index: MementoIndex): SearchDoc[] {
	const { companyById, projectById, contactById } = relations(index);
	const attrById = new Map(index.attributes.map((a) => [a._id, a]));
	const org = orgNames(index.contacts);
	const withOpenFollowUp = new Set((index.followUps ?? []).filter((f) => !f.done).flatMap((f) => f.contactIds));
	// News that names someone or has a talking point for them.
	const newsByContact = new Map<string, string[]>();
	for (const n of index.news ?? []) {
		for (const id of new Set([...n.mentionedContactIds, ...n.talkingPoints.map((p) => p.contactId)])) {
			newsByContact.set(id, [...(newsByContact.get(id) ?? []), `${n.title} ${n.summary}`]);
		}
	}
	// Connections are stored once but count for both people.
	const linkedNames = new Map<string, string[]>();
	for (const c of index.contacts) {
		for (const l of c.links ?? []) {
			const other = contactById.get(l.contactId);
			if (!other) continue;
			linkedNames.set(c._id, [...(linkedNames.get(c._id) ?? []), contactName(other)]);
			linkedNames.set(other._id, [...(linkedNames.get(other._id) ?? []), contactName(c)]);
		}
	}
	const eventsByContact = new Map<string, typeof index.events>();
	for (const e of index.events) {
		for (const cid of e.contactIds) {
			if (!eventsByContact.has(cid)) eventsByContact.set(cid, []);
			eventsByContact.get(cid)!.push(e);
		}
	}

	return index.contacts.map((c) => {
		const { all, text, add } = collector();

		add('name', contactName(c), 'name');
		add('name', [c.name.given, c.name.family].filter(Boolean).join(' '), 'name');
		c.aliases.forEach((a) => add('name', a, 'name'));
		for (const e of c.employment) {
			const co = companyById.get(e.companyId);
			const keys = e.ended ? ['company'] : ['company', 'works'];
			if (co) {
				add('company', co.name, ...keys);
				co.aliases.forEach((a) => add('company', a, ...keys));
				add('company', co.industry, ...keys);
			}
			add('company', e.role, 'role');
		}

		const projects: ProjectRow[] = [];
		for (const r of c.projects ?? []) {
			const p = projectById.get(r.projectId);
			if (!p) continue;
			const row = collector();
			row.add('projects', p.name, 'project');
			p.aliases.forEach((a) => row.add('projects', a, 'project'));
			const roleSeg = row.add('projects', r.role);
			if (roleSeg) (text.role ??= []).push(roleSeg);
			const client = p.clientId ? companyById.get(p.clientId) : null;
			if (client) {
				row.add('projects', client.name, 'client');
				client.aliases.forEach((a) => row.add('projects', a, 'client'));
			}
			all.push(...row.all);
			p.topics.forEach((tp) => add('projects', tp));
			projects.push({
				id: p._id,
				clientId: p.clientId,
				topics: p.topics,
				side: r.side,
				meInvolved: p.me.involved,
				all: row.all,
				text: row.text,
				tags: { topic: p.topics },
				enums: { side: [r.side] }
			});
		}

		c.tags.forEach((tg) => add('tags', tg));
		(newsByContact.get(c._id) ?? []).forEach((n) => add('notes', n, 'news'));
		// Reporting lines: searchable by the names around the person (not free text).
		const lines = org.get(c._id);
		const named = (key: string, names: string[] | undefined) => {
			for (const n of names ?? []) {
				const s = seg('company', n);
				if (s) (text[key] ??= []).push(s);
			}
		};
		named('reports', lines?.managers);
		named('under', lines?.above);
		named('peer', lines?.peers);
		named('dotted', lines?.dotted);
		named('linked', linkedNames.get(c._id));
		const a = c.appearance;
		[a.hair, a.eyes, a.facialHair, a.recogniseBy, a.build, a.height, a.ageRange].forEach((v) => add('appearance', v, 'looks'));
		if (a.glasses === 'always' || a.glasses === 'sometimes') add('appearance', 'glasses Brille', 'looks');
		c.nationality.forEach((n) => add('appearance', n, 'nat'));
		c.languages.forEach((l) => add('appearance', l, 'lang'));
		add('appearance', c.location.city, 'city');
		add('appearance', c.location.country, 'country');
		add('notes', c.notes, 'notes');
		add('notes', c.met.place, 'met');
		add('notes', c.met.occasion, 'met');
		add('notes', c.pronunciation);
		c.channels.forEach((ch) => add('notes', ch.value));
		if (c.met.introducedBy) {
			const intro = contactById.get(c.met.introducedBy);
			const s = intro ? seg('notes', contactName(intro)) : null;
			if (s) (text.via ??= []).push(s);
		}
		for (const cv of c.custom) {
			const def = attrById.get(cv.defId);
			const value = Array.isArray(cv.value) ? cv.value.join(', ') : cv.value;
			add('notes', value, ...(def ? [`custom:${attrSlug(def.label)}`] : []));
		}
		const evs = eventsByContact.get(c._id) ?? [];
		const eventRows = evs.map(eventRow);
		for (const r of eventRows) {
			all.push(...r.all);
			for (const s of r.text?.event ?? []) (text.event ??= []).push(s);
		}
		const evDates = evs.map((e) => e.date).filter((d): d is FuzzyDate => !!d);
		return {
			contact: c,
			all,
			text,
			tags: { tag: c.tags },
			enums: { rel: [c.relationshipType], status: [c.status], level: currentJobsAt(c).map((j) => j.level).filter(Boolean) },
			nums: { close: c.closeness ?? 0 },
			dates: { met: c.met.date ? [c.met.date] : [], event: evDates, when: [...(c.met.date ? [c.met.date] : []), ...evDates] },
			days: { last: c.lastContactAt },
			flag: contactFlag(c, projects.length > 0, evs.length > 0, projects.some((p) => p.meInvolved), index.settings, withOpenFollowUp.has(c._id), newsByContact.has(c._id)),
			scopes: { project: projects, event: eventRows },
			eventDates: evs.map((e) => ({ date: e.date, type: e.type as string })),
			metDate: c.met.date,
			companyIds: c.employment.map((e) => ({ id: e.companyId, current: !e.ended })),
			projects
		};
	});
}

// ------------------------------------------------------------------ results

export interface Hit {
	doc: SearchDoc;
	score: number;
	/** Why it matched: the best non-name segment, trimmed around the match. */
	snippet: { field: SearchField; text: string } | null;
}

// ------------------------------------------------------------------ filters

export interface Filters {
	/** The query-language text. */
	q: string;
	tags: string[];
	notTags: string[];
	tagMode: 'all' | 'any';
	relationshipType: string;
	status: string;
	closenessMin: number | null;
	country: string;
	nationality: string;
	language: string;
	company: string;
	companyMode: 'current' | 'ever';
	/** On a project for this client (company id). */
	client: string;
	/** On a project with this topic. */
	topic: string;
	/** On this project (id). */
	project: string;
	/** Side on the matching project(s). */
	side: string;
	from: string;
	to: string;
	eventType: string;
	introducedBy: string;
	/** Last contact older than N months (or never). */
	staleMonths: number | null;
	/** defId → required value. */
	custom: Record<string, string>;
	archived: boolean;
}

export const emptyFilters = (): Filters => ({
	q: '',
	tags: [],
	notTags: [],
	tagMode: 'all',
	relationshipType: '',
	status: '',
	closenessMin: null,
	country: '',
	nationality: '',
	language: '',
	company: '',
	companyMode: 'ever',
	client: '',
	topic: '',
	project: '',
	side: '',
	from: '',
	to: '',
	eventType: '',
	introducedBy: '',
	staleMonths: null,
	custom: {},
	archived: false
});

const eqi = (a: string, b: string) => segment(a).folded.trim() === segment(b).folded.trim();

function monthsAgo(n: number, now: Date): string {
	const d = new Date(now);
	d.setMonth(d.getMonth() - n);
	return d.toISOString().slice(0, 10);
}

/** The rail's structured facets. Archived contacts are hidden unless asked for. */
export function passesFilters(doc: SearchDoc, f: Filters, now = new Date(), showArchived = f.archived, showStubs = false): boolean {
	const c = doc.contact;
	if (!showArchived && c.archived) return false;
	// Placeholders (people not met yet) live in org charts, not on the face wall.
	if (!showStubs && c.stub) return false;
	if (f.tags.length) {
		const has = (t: string) => c.tags.includes(t);
		if (f.tagMode === 'all' ? !f.tags.every(has) : !f.tags.some(has)) return false;
	}
	if (f.notTags.some((t) => c.tags.includes(t))) return false;
	if (f.relationshipType && c.relationshipType !== f.relationshipType) return false;
	if (f.status && c.status !== f.status) return false;
	if (f.closenessMin && (c.closeness ?? 0) < f.closenessMin) return false;
	if (f.country && !eqi(c.location.country, f.country)) return false;
	if (f.nationality && !c.nationality.some((n) => eqi(n, f.nationality))) return false;
	if (f.language && !c.languages.some((l) => eqi(l, f.language))) return false;
	if (f.company && !doc.companyIds.some((x) => x.id === f.company && (f.companyMode === 'ever' || x.current))) return false;
	if (f.client || f.topic || f.project || f.side) {
		// All project conditions must hold on the same project.
		const ok = doc.projects.some(
			(p) =>
				(!f.client || p.clientId === f.client) &&
				(!f.topic || p.topics.includes(f.topic)) &&
				(!f.project || p.id === f.project) &&
				(!f.side || p.side === f.side)
		);
		if (!ok) return false;
	}
	if (f.introducedBy && c.met.introducedBy !== f.introducedBy) return false;
	if (f.from || f.to || f.eventType) {
		const dates = [...(doc.metDate && !f.eventType ? [{ date: doc.metDate, type: '' }] : []), ...doc.eventDates];
		const ok = dates.some(
			(e) => (!f.eventType || e.type === f.eventType) && overlaps(e.date, f.from || undefined, f.to || undefined)
		);
		if (!ok) return false;
	}
	if (f.staleMonths) {
		const cutoff = monthsAgo(f.staleMonths, now);
		if (c.lastContactAt && c.lastContactAt >= cutoff) return false;
	}
	for (const [defId, want] of Object.entries(f.custom)) {
		if (!want) continue;
		const cv = c.custom.find((x) => x.defId === defId);
		if (!cv) return false;
		const vals = Array.isArray(cv.value) ? cv.value : [cv.value];
		if (!vals.some((v) => eqi(v, want))) return false;
	}
	return true;
}

/**
 * Filter, match and rank. Pass a pre-parsed query to avoid re-parsing.
 * Without a query: most recently in contact first.
 */
export function search(docs: SearchDoc[], f: Filters, now = new Date(), parsed: ParsedQuery = parseQuery(f.q, CONTACT_SCHEMA)): Hit[] {
	const hits: Hit[] = [];
	const showArchived = f.archived || parsed.wantsArchived;
	for (const d of docs) {
		if (!passesFilters(d, f, now, showArchived, parsed.wantsStubs)) continue;
		const h = evaluate(d, parsed, now);
		if (h) hits.push({ doc: d, ...h });
	}
	return hits.sort((a, b) => {
		if (b.score !== a.score) return b.score - a.score;
		const la = a.doc.contact.lastContactAt ?? '';
		const lb = b.doc.contact.lastContactAt ?? '';
		if (la !== lb) return la < lb ? 1 : -1;
		return contactName(a.doc.contact).localeCompare(contactName(b.doc.contact));
	});
}

// ------------------------------------------------------------------ URL state

export function filtersToParams(f: Filters): URLSearchParams {
	const p = new URLSearchParams();
	const set = (k: string, v: string | number | null | undefined) => {
		if (v !== '' && v !== null && v !== undefined) p.set(k, String(v));
	};
	set('q', f.q);
	if (f.tags.length) p.set('tags', f.tags.join(','));
	if (f.notTags.length) p.set('not', f.notTags.join(','));
	if (f.tagMode === 'any') p.set('tagMode', 'any');
	set('rel', f.relationshipType);
	set('status', f.status);
	set('close', f.closenessMin);
	set('country', f.country);
	set('nat', f.nationality);
	set('lang', f.language);
	set('company', f.company);
	if (f.company && f.companyMode === 'current') p.set('companyMode', 'current');
	set('client', f.client);
	set('topic', f.topic);
	set('project', f.project);
	set('side', f.side);
	set('from', f.from);
	set('to', f.to);
	set('type', f.eventType);
	set('intro', f.introducedBy);
	set('stale', f.staleMonths);
	for (const [k, v] of Object.entries(f.custom)) if (v) p.set(`a.${k}`, v);
	if (f.archived) p.set('archived', '1');
	return p;
}

export function filtersFromParams(p: ReadonlyParams): Filters {
	const f = emptyFilters();
	const list = (k: string) => (p.get(k) ?? '').split(',').filter(Boolean);
	const num = (k: string) => {
		const n = Number(p.get(k));
		return Number.isFinite(n) && n > 0 ? n : null;
	};
	f.q = p.get('q') ?? '';
	f.tags = list('tags');
	f.notTags = list('not');
	f.tagMode = p.get('tagMode') === 'any' ? 'any' : 'all';
	f.relationshipType = p.get('rel') ?? '';
	f.status = p.get('status') ?? '';
	f.closenessMin = num('close');
	f.country = p.get('country') ?? '';
	f.nationality = p.get('nat') ?? '';
	f.language = p.get('lang') ?? '';
	f.company = p.get('company') ?? '';
	f.companyMode = p.get('companyMode') === 'current' ? 'current' : 'ever';
	f.client = p.get('client') ?? '';
	f.topic = p.get('topic') ?? '';
	f.project = p.get('project') ?? '';
	f.side = p.get('side') ?? '';
	f.from = p.get('from') ?? '';
	f.to = p.get('to') ?? '';
	f.eventType = p.get('type') ?? '';
	f.introducedBy = p.get('intro') ?? '';
	f.staleMonths = num('stale');
	for (const [k, v] of p) if (k.startsWith('a.') && v) f.custom[k.slice(2)] = v;
	f.archived = p.get('archived') === '1';
	return f;
}

/** Number of active facet filters (excluding the text query). */
export function activeFilterCount(f: Filters): number {
	const e = emptyFilters();
	let n = 0;
	for (const k of Object.keys(e) as (keyof Filters)[]) {
		if (k === 'q' || k === 'tagMode' || k === 'companyMode') continue;
		const v = f[k];
		if (Array.isArray(v) ? v.length : typeof v === 'object' && v ? Object.values(v).some(Boolean) : v) n++;
	}
	return n;
}
