/**
 * What each Memento list can be searched by: the query fields per entity
 * (people, companies, projects, events), the vocabulary for suggestions, and
 * the builders that turn records into query subjects. People are built in
 * `search.ts` (they also feed the filter rail); the rest live here.
 */
import { contactName, EVENT_TYPES, LEVELS, PROJECT_SIDES, PROJECT_STATUSES, RELATIONSHIP_TYPES, STATUSES, isOverdue, type MementoSettingsDTO } from './types';
import type { CompanyDTO, ContactDTO, EventDTO, MementoIndex, ProjectDTO } from './types';
import { segment, type Seg, type SearchField } from './text';
import type { FieldDef, Period, QuerySchema, Subject, Vocab } from './query';
import type { FuzzyDate } from './fuzzyDate';

// ------------------------------------------------------------------ field helpers

type Opts = Omit<FieldDef, 'key' | 'kind' | 'aliases' | 'example'>;
const f = (key: string, kind: FieldDef['kind'], aliases: string[], example: string, o: Opts = {}): FieldDef => ({ key, kind, aliases, example, ...o });

const year = new Date().getFullYear();
const DATE_TEMPLATES = [String(year), String(year - 1), '3m', `${year - 2}..${year}`];
const AGO_TEMPLATES = ['>6m', '>1y', '<3m', '<2w'];

const typeField = (scope?: string) =>
	f('type', 'enum', ['typ'], 'type:meal', { values: EVENT_TYPES, labelPrefix: 'ev_', ...(scope ? { scope } : {}) });
const whenJoining = (example: string) => f('when', 'date', ['date', 'wann', 'datum'], example, { joins: 'event', templates: DATE_TEMPLATES });
const eventJoining = () => f('event', 'textdate', ['ev', 'erlebnis'], 'event:fondue', { joins: 'event' });

// ------------------------------------------------------------------ schemas

export const HAS_CONTACT = ['photo', 'email', 'phone', 'linkedin', 'project', 'notes', 'birthday', 'events', 'followup', 'news'] as const;

export const CONTACT_SCHEMA: QuerySchema = {
	entity: 'contact',
	custom: true,
	quick: ['tag', 'topic', 'client', 'company', 'project'],
	fields: [
		f('name', 'text', ['n'], 'name:stef', { source: 'names' }),
		f('company', 'text', ['co', 'firma'], 'company:roche', { source: 'companies' }),
		f('works', 'text', ['at', 'bei', 'arbeitet'], 'works:ubs', { source: 'companies' }),
		f('role', 'text', ['job', 'rolle'], 'role:architect', { source: 'roles' }),
		f('client', 'text', ['kunde'], 'client:sbb', { scope: 'project', source: 'clients' }),
		f('project', 'text', ['p', 'projekt'], 'project:orion', { scope: 'project', source: 'projects' }),
		f('topic', 'tag', ['thema'], 'topic:iam,pam', { scope: 'project', source: 'topics' }),
		f('side', 'enum', ['seite'], 'side:client', { scope: 'project', values: PROJECT_SIDES, labelPrefix: 'side_' }),
		f('tag', 'tag', ['t'], '#investor', { source: 'tags' }),
		f('reports', 'text', ['boss', 'chef', 'vorgesetzt', 'berichtet'], 'reports:beat', { source: 'names' }),
		f('under', 'text', ['unter', 'below'], 'under:petra', { source: 'names' }),
		f('peer', 'text', ['peers', 'kollege'], 'peer:beat', { source: 'names' }),
		f('dotted', 'text', ['gestrichelt'], 'dotted:ciso', { source: 'names' }),
		f('level', 'enum', ['ebene', 'stufe'], 'level:head', { values: LEVELS, labelPrefix: 'lvl_' }),
		f('linked', 'text', ['link', 'verbunden', 'knows'], 'linked:beat', { source: 'names' }),
		f('rel', 'enum', ['relationship', 'beziehung'], 'rel:colleague', { values: RELATIONSHIP_TYPES, labelPrefix: 'rel_' }),
		f('status', 'enum', [], 'status:dormant', { values: STATUSES, labelPrefix: 'status_' }),
		f('close', 'number', ['closeness', 'nähe'], 'close>=4', { templates: ['5', '>=4', '>=3', '<=2'] }),
		f('city', 'text', ['stadt', 'ort'], 'city:bern', { source: 'cities' }),
		f('country', 'text', ['land'], 'country:switzerland', { source: 'countries' }),
		f('nat', 'text', ['nationality', 'nationalität'], 'nat:italian', { source: 'nats' }),
		f('lang', 'text', ['language', 'sprache'], 'lang:french', { source: 'langs' }),
		f('looks', 'text', ['look', 'appearance', 'aussehen'], 'looks:"red hair"'),
		f('met', 'textdate', ['getroffen'], 'met:2023', { templates: DATE_TEMPLATES }),
		eventJoining(),
		typeField('event'),
		whenJoining('when:2024'),
		f('last', 'date', ['zuletzt'], 'last>6m', { templates: AGO_TEMPLATES }),
		f('notes', 'text', ['note', 'notizen'], 'notes:marathon'),
		f('via', 'text', ['intro', 'über'], 'via:sophie', { source: 'names' }),
		f('news', 'text', ['nachrichten'], 'news:cio'),
		f('has', 'flag', ['hat'], 'has:photo', { values: HAS_CONTACT }),
		f('is', 'flag', ['ist'], 'is:overdue', { values: ['archived', 'overdue', 'me', 'stub'] })
	],
	examples: [
		['lena brunner', 'q_ex_words'],
		['"green scarf"', 'q_ex_phrase'],
		['company:roche', 'q_ex_field'],
		['client:"zurich insurance"', 'q_ex_quoted'],
		['#investor', 'q_ex_tag'],
		['topic:iam,pam', 'q_ex_list'],
		['-#recruiter', 'q_ex_not'],
		['#mentor OR #investor', 'q_ex_or'],
		['(city:bern | city:basel) rel:client', 'q_ex_group'],
		['close>=4', 'q_ex_compare'],
		['met:2023 when:2023..2024', 'q_ex_date'],
		['last>6m', 'q_ex_ago'],
		['has:photo is:overdue', 'q_ex_flag'],
		['reports:beat', 'q_ex_reports'],
		['under:petra level:head', 'q_ex_under'],
		['peer:beat', 'q_ex_peer']
	]
};

export const COMPANY_SCHEMA: QuerySchema = {
	entity: 'company',
	quick: ['tag', 'industry', 'project', 'topic'],
	fields: [
		f('name', 'text', ['n'], 'name:swiss', { source: 'companies' }),
		f('industry', 'text', ['branche'], 'industry:bank*', { source: 'industries' }),
		f('location', 'text', ['ort', 'city', 'stadt'], 'location:zurich', { source: 'companyLocations' }),
		f('tag', 'tag', ['t'], '#client', { source: 'companyTags' }),
		f('people', 'text', ['person', 'personen', 'leute'], 'people:lena', { source: 'names' }),
		f('project', 'text', ['p', 'projekt'], 'project:orion', { scope: 'project', source: 'projects' }),
		f('topic', 'tag', ['thema'], 'topic:iam', { scope: 'project', source: 'topics' }),
		f('status', 'enum', [], 'status:active', { scope: 'project', values: PROJECT_STATUSES, labelPrefix: 'ps_' }),
		eventJoining(),
		typeField('event'),
		whenJoining('when:2025'),
		f('notes', 'text', ['note', 'notizen'], 'notes:budget'),
		f('news', 'text', ['nachrichten'], 'news:tender'),
		f('has', 'flag', ['hat'], 'has:logo', { values: ['logo', 'image', 'website', 'notes', 'people', 'projects', 'events', 'news'] })
	],
	examples: [
		['insurance', 'q_ex_words'],
		['industry:bank*', 'q_ex_field'],
		['#client', 'q_ex_tag'],
		['people:lena', 'q_ex_company_people'],
		['topic:iam status:active', 'q_ex_company_scope'],
		['-has:logo', 'q_ex_not'],
		['industry:bank OR industry:insurance', 'q_ex_or'],
		['type:meal when:2025', 'q_ex_same_event']
	]
};

export const PROJECT_SCHEMA: QuerySchema = {
	entity: 'project',
	quick: ['client', 'topic', 'member', 'name'],
	fields: [
		f('name', 'text', ['n', 'projekt'], 'name:orion', { source: 'projects' }),
		f('client', 'text', ['kunde'], 'client:sbb', { source: 'clients' }),
		f('topic', 'tag', ['tag', 't', 'thema'], 'topic:iam,pam', { source: 'topics' }),
		f('status', 'enum', [], 'status:active', { values: PROJECT_STATUSES, labelPrefix: 'ps_' }),
		f('member', 'text', ['people', 'person', 'mitglied'], 'member:lena', { scope: 'member', source: 'names', person: true }),
		f('side', 'enum', ['seite'], 'side:client', { scope: 'member', values: PROJECT_SIDES, labelPrefix: 'side_' }),
		f('role', 'text', ['rolle'], 'role:architect', { scope: 'member', source: 'roles' }),
		f('period', 'date', ['zeitraum'], 'period:2024', { templates: DATE_TEMPLATES }),
		f('location', 'text', ['ort'], 'location:bern'),
		f('notes', 'text', ['note', 'notizen'], 'notes:budget'),
		eventJoining(),
		typeField('event'),
		whenJoining('when:2025'),
		f('has', 'flag', ['hat'], 'has:members', { values: ['client', 'members', 'events', 'notes'] }),
		f('is', 'flag', ['ist'], 'is:me', { values: ['me'] })
	],
	examples: [
		['identity', 'q_ex_words'],
		['client:sbb', 'q_ex_field'],
		['#iam,pam', 'q_ex_list'],
		['member:lena side:firm', 'q_ex_project_member'],
		['member:me role:lead', 'q_ex_project_me'],
		['status:active -is:me', 'q_ex_not'],
		['period:2024..', 'q_ex_date'],
		['(client:sbb | client:ubs) #iam', 'q_ex_group']
	]
};

export const EVENT_SCHEMA: QuerySchema = {
	entity: 'event',
	quick: ['with', 'company', 'project', 'tag'],
	fields: [
		f('title', 'text', ['name', 'titel'], 'title:fondue', { source: 'titles' }),
		f('text', 'text', ['description', 'beschreibung', 'notes'], 'text:cookies'),
		typeField(),
		f('when', 'date', ['date', 'wann', 'datum'], 'when:2025', { templates: [...DATE_TEMPLATES, ...AGO_TEMPLATES] }),
		f('place', 'text', ['location', 'ort'], 'place:bern', { source: 'places' }),
		f('with', 'text', ['people', 'mit'], 'with:beat', { source: 'names', person: true }),
		f('company', 'text', ['co', 'firma'], 'company:sbb', { source: 'companies' }),
		f('project', 'text', ['p', 'projekt'], 'project:orion', { source: 'projects' }),
		f('client', 'text', ['kunde'], 'client:sbb', { source: 'clients' }),
		f('tag', 'tag', ['t'], '#pitch', { source: 'eventTags' }),
		f('has', 'flag', ['hat'], 'has:description', { values: ['description', 'company', 'project', 'date', 'place'] })
	],
	examples: [
		['fondue', 'q_ex_words'],
		['type:meal when:2023', 'q_ex_field'],
		['with:beat', 'q_ex_event_with'],
		['with:me with:beat', 'q_ex_event_me'],
		['client:sbb', 'q_ex_event_client'],
		['when>1y', 'q_ex_event_ago'],
		['-has:description', 'q_ex_not'],
		['type:call OR type:meeting', 'q_ex_or']
	]
};

// ------------------------------------------------------------------ vocabulary

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function buildVocab(index: MementoIndex, slug: (label: string) => string): Vocab {
	const companyName = new Map(index.companies.map((c) => [c._id, c.name]));
	const projects = index.projects ?? [];
	return {
		lists: {
			names: uniq(index.contacts.map((c) => contactName(c))),
			companies: uniq(index.companies.map((c) => c.name)),
			clients: uniq(projects.map((p) => (p.clientId ? (companyName.get(p.clientId) ?? '') : ''))),
			projects: uniq(projects.map((p) => p.name)),
			roles: uniq(index.contacts.flatMap((c) => [...c.employment.map((e) => e.role), ...(c.projects ?? []).map((r) => r.role)])),
			tags: uniq(index.contacts.flatMap((c) => c.tags)),
			topics: uniq(projects.flatMap((p) => p.topics)),
			cities: uniq(index.contacts.map((c) => c.location.city)),
			countries: uniq(index.contacts.map((c) => c.location.country)),
			nats: uniq(index.contacts.flatMap((c) => c.nationality)),
			langs: uniq(index.contacts.flatMap((c) => c.languages)),
			industries: uniq(index.companies.map((c) => c.industry)),
			companyLocations: uniq(index.companies.map((c) => c.location)),
			companyTags: uniq(index.companies.flatMap((c) => c.tags)),
			eventTags: uniq(index.events.flatMap((e) => e.tags)),
			places: uniq(index.events.map((e) => e.location)),
			titles: uniq(index.events.map((e) => e.title))
		},
		custom: index.attributes.map((a) => ({ slug: slug(a.label), label: a.label, options: a.options })),
		marks: Object.fromEntries(index.companies.filter((c) => c.icon || c.iconDark).map((c) => [c.name, { icon: c.icon, iconDark: c.iconDark }]))
	};
}

// ------------------------------------------------------------------ subject helpers

export function seg(field: SearchField, text: string | null | undefined): Seg | null {
	return text && text.trim() ? { ...segment(text), field } : null;
}
/** Collects text into `all` and per-field lists at once. */
export function collector() {
	const all: Seg[] = [];
	const text: Record<string, Seg[]> = {};
	const add = (field: SearchField, value: string | null | undefined, ...keys: string[]) => {
		const s = seg(field, value);
		if (!s) return null;
		all.push(s);
		for (const k of keys) (text[k] ??= []).push(s);
		return s;
	};
	return { all, text, add };
}
const periods = (...ds: (FuzzyDate | null | undefined)[]): Period[] => ds.filter((d): d is FuzzyDate => !!d);

/** An event as a row: what `type:`/`when:`/`event:` look at when scoped together. */
export function eventRow(e: EventDTO): Subject {
	const c = collector();
	c.add('events', e.title, 'event');
	c.add('events', e.description, 'event');
	c.add('events', e.location, 'event');
	e.tags.forEach((tg) => c.add('events', tg, 'event'));
	const d = periods(e.date);
	return { all: c.all, text: c.text, enums: { type: [e.type] }, dates: { when: d, event: d } };
}

/** Lookups shared by the builders. */
export function relations(index: MementoIndex) {
	const companyById = new Map(index.companies.map((c) => [c._id, c]));
	const projectById = new Map((index.projects ?? []).map((p) => [p._id, p]));
	const contactById = new Map(index.contacts.map((c) => [c._id, c]));
	return { companyById, projectById, contactById };
}

// ------------------------------------------------------------------ companies

export interface CompanySubject extends Subject {
	company: CompanyDTO;
}

export function buildCompanySubjects(index: MementoIndex): CompanySubject[] {
	const { projectById } = relations(index);
	return index.companies.map((co) => {
		const c = collector();
		c.add('name', co.name, 'name');
		co.aliases.forEach((a) => c.add('name', a, 'name'));
		c.add('company', co.industry, 'industry');
		c.add('appearance', co.location, 'location');
		co.tags.forEach((tg) => c.add('tags', tg));
		c.add('notes', co.notes, 'notes');
		c.add('notes', co.website);
		const news = (index.news ?? []).filter((n) => n.companyId === co._id);
		for (const n of news) c.add('notes', `${n.title} ${n.summary}`, 'news');
		const people = index.contacts.filter((p) => p.employment.some((e) => e.companyId === co._id));
		for (const p of people) c.add('projects', contactName(p), 'people');
		const projects = (index.projects ?? []).filter((p) => p.clientId === co._id);
		const projectRows: Subject[] = projects.map((p) => {
			const r = collector();
			r.add('projects', p.name, 'project');
			p.aliases.forEach((a) => r.add('projects', a, 'project'));
			c.all.push(...r.all);
			p.topics.forEach((tp) => c.add('projects', tp));
			return { all: r.all, text: r.text, tags: { topic: p.topics }, enums: { status: [p.status] } };
		});
		const events = index.events.filter((e) => e.companyId === co._id || (e.projectId && projectById.get(e.projectId)?.clientId === co._id));
		const eventRows = events.map(eventRow);
		for (const r of eventRows) c.all.push(...r.all);
		const evText = eventRows.flatMap((r) => r.text?.event ?? []);
		const evDates = eventRows.flatMap((r) => r.dates?.when ?? []);
		return {
			company: co,
			all: c.all,
			text: { ...c.text, event: evText },
			tags: { tag: co.tags },
			dates: { when: evDates, event: evDates },
			scopes: { project: projectRows, event: eventRows },
			flag: (key, v) =>
				key === 'has' &&
				(v === 'logo'
					? !!(co.icon || co.iconDark)
					: v === 'image'
						? !!co.image
						: v === 'website'
							? !!co.website
							: v === 'notes'
								? !!co.notes.trim()
								: v === 'people'
									? people.length > 0
									: v === 'projects'
										? projects.length > 0
										: v === 'events'
											? events.length > 0
											: v === 'news'
												? news.length > 0
												: false)
		};
	});
}

// ------------------------------------------------------------------ projects

export interface ProjectSubject extends Subject {
	project: ProjectDTO;
	members: ContactDTO[];
}

export function buildProjectSubjects(index: MementoIndex): ProjectSubject[] {
	const { companyById } = relations(index);
	return (index.projects ?? []).map((p) => {
		const c = collector();
		c.add('name', p.name, 'name');
		p.aliases.forEach((a) => c.add('name', a, 'name'));
		const client = p.clientId ? companyById.get(p.clientId) : null;
		if (client) {
			c.add('company', client.name, 'client');
			client.aliases.forEach((a) => c.add('company', a, 'client'));
		}
		p.topics.forEach((tp) => c.add('tags', tp));
		c.add('appearance', p.location, 'location');
		c.add('notes', p.notes, 'notes');
		c.add('notes', p.me.role);
		const members = index.contacts.filter((x) => (x.projects ?? []).some((r) => r.projectId === p._id));
		const memberRows: Subject[] = members.map((m) => {
			const r = collector();
			const role = m.projects.find((x) => x.projectId === p._id)!;
			r.add('projects', contactName(m), 'member');
			r.add('projects', role.role, 'role');
			c.all.push(...r.all);
			return { all: r.all, text: r.text, enums: { side: [role.side] } };
		});
		// Me, as a member row of my own: `member:me role:lead`.
		if (p.me.involved) {
			const r = collector();
			r.add('projects', p.me.role, 'role');
			memberRows.push({ all: [], text: r.text, enums: { side: ['firm'] }, self: true });
		}
		const events = index.events.filter((e) => e.projectId === p._id);
		const eventRows = events.map(eventRow);
		for (const r of eventRows) c.all.push(...r.all);
		const evDates = eventRows.flatMap((r) => r.dates?.when ?? []);
		return {
			project: p,
			members,
			all: c.all,
			text: { ...c.text, event: eventRows.flatMap((r) => r.text?.event ?? []) },
			tags: { topic: p.topics },
			enums: { status: [p.status] },
			dates: { period: periods(p.period), when: evDates, event: evDates },
			scopes: { member: memberRows, event: eventRows },
			flag: (key, v) =>
				key === 'is'
					? v === 'me' && p.me.involved
					: v === 'client'
						? !!p.clientId
						: v === 'members'
							? members.length > 0
							: v === 'events'
								? events.length > 0
								: v === 'notes'
									? !!p.notes.trim()
									: false
		};
	});
}

// ------------------------------------------------------------------ events

export interface EventSubject extends Subject {
	event: EventDTO;
}

export function buildEventSubjects(index: MementoIndex): EventSubject[] {
	const { companyById, projectById, contactById } = relations(index);
	return index.events.map((e) => {
		const c = collector();
		c.add('name', e.title, 'title');
		c.add('notes', e.description, 'text');
		c.add('appearance', e.location, 'place');
		e.tags.forEach((tg) => c.add('tags', tg));
		for (const id of e.contactIds) {
			const p = contactById.get(id);
			if (p) c.add('projects', contactName(p), 'with');
		}
		// The event's company is also its client (`client:` = it or the project's client).
		const co = e.companyId ? companyById.get(e.companyId) : null;
		if (co) {
			c.add('company', co.name, 'company', 'client');
			co.aliases.forEach((a) => c.add('company', a, 'company', 'client'));
		}
		const pr = e.projectId ? projectById.get(e.projectId) : null;
		if (pr) {
			c.add('projects', pr.name, 'project');
			pr.aliases.forEach((a) => c.add('projects', a, 'project'));
			const client = pr.clientId ? companyById.get(pr.clientId) : null;
			if (client) {
				c.add('company', client.name, 'client');
				client.aliases.forEach((a) => c.add('company', a, 'client'));
			}
		}
		return {
			event: e,
			// Events are my own log: I was at every one of them.
			self: true,
			all: c.all,
			text: c.text,
			tags: { tag: e.tags },
			enums: { type: [e.type] },
			dates: { when: periods(e.date) },
			flag: (key, v) =>
				key === 'has' &&
				(v === 'description'
					? !!e.description.trim()
					: v === 'company'
						? !!e.companyId
						: v === 'project'
							? !!e.projectId
							: v === 'date'
								? !!e.date
								: v === 'place'
									? !!e.location.trim()
									: false)
		};
	});
}

/** The contact-specific flags, shared with `search.ts`. */
export function contactFlag(
	c: ContactDTO,
	hasProjects: boolean,
	hasEvents: boolean,
	meOnProject: boolean,
	settings?: MementoSettingsDTO,
	hasOpenFollowUp = false,
	hasNews = false
) {
	return (key: string, v: string, now: Date): boolean => {
		if (key === 'is') return v === 'archived' ? c.archived : v === 'overdue' ? isOverdue(c, now, settings) : v === 'me' ? meOnProject : v === 'stub' ? c.stub : false;
		switch (v) {
			case 'photo':
				return c.photos.length > 0;
			case 'email':
				return c.channels.some((x) => x.kind === 'email');
			case 'phone':
				return c.channels.some((x) => x.kind === 'phone');
			case 'linkedin':
				return !!c.linkedinUrl;
			case 'project':
				return hasProjects;
			case 'notes':
				return !!c.notes.trim();
			case 'birthday':
				return c.dates.some((x) => x.kind === 'birthday');
			case 'events':
				return hasEvents;
			case 'followup':
				return hasOpenFollowUp;
			case 'news':
				return hasNews;
		}
		return false;
	};
}
