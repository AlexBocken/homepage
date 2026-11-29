import { describe, expect, it } from 'vitest';
import { attrSlug, buildDocs, emptyFilters, search } from './search';
import { lex, parseDateValue, parseQuery, suggest } from './query';
import { CONTACT_SCHEMA as S, buildVocab } from './schemas';
import { emptyContactInput, tagHue, type ContactDTO, type MementoIndex } from './types';
import { fuzzyFromInput } from './fuzzyDate';

function contact(id: string, over: Partial<ContactDTO>): ContactDTO {
	return { ...emptyContactInput(), _id: id, photos: [], employment: [], projects: [], lastContactAt: null, createdAt: '2020-01-01T00:00:00Z', updatedAt: '', ...over } as ContactDTO;
}

const index: MementoIndex = {
	companies: [
		{ _id: 'firm', name: 'Halden & Partner', aliases: ['H&P'], website: '', industry: 'Consulting', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' },
		{ _id: 'sbb', name: 'SBB', aliases: ['CFF'], website: '', industry: 'Transport', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' },
		{ _id: 'zurich', name: 'Zurich Insurance', aliases: [], website: '', industry: 'Insurance', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' }
	],
	projects: [
		{ _id: 'p1', name: 'Identity Programme', aliases: ['Orion'], clientId: 'sbb', topics: ['iam'], period: null, status: 'done', location: '', notes: '', me: { involved: true, role: '' } },
		{ _id: 'p2', name: 'Cloud platform', aliases: [], clientId: 'zurich', topics: ['cloud', 'pam'], period: null, status: 'lost', location: '', notes: '', me: { involved: false, role: '' } }
	],
	attributes: [{ _id: 'a1', label: 'Dietary needs', kind: 'text', options: [] }],
	contacts: [
		contact('lena', {
			name: { given: 'Lena', family: 'Brunner', display: '' },
			employment: [{ companyId: 'firm', role: 'Senior Manager', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }],
			projects: [
				{ projectId: 'p1', role: 'Programme lead', side: 'firm' },
				{ projectId: 'p2', role: 'Advisor', side: 'firm' }
			],
			tags: ['iam', 'running'],
			relationshipType: 'colleague',
			closeness: 5,
			location: { city: 'Zürich', country: 'Switzerland' },
			appearance: { ageRange: '30s', height: 'tall', build: '', hair: 'dark blonde bob', eyes: '', glasses: 'always', facialHair: '', recogniseBy: 'green scarf in winter' },
			met: { date: fuzzyFromInput('month', '2021-03'), place: 'Office', occasion: 'Onboarding', introducedBy: null },
			custom: [{ defId: 'a1', value: 'Vegetarian' }],
			channels: [{ kind: 'email', value: 'lena@example.com', label: '' }],
			lastContactAt: '2026-11-01'
		}),
		contact('beat', {
			name: { given: 'Beat', family: 'Zimmermann', display: '' },
			employment: [{ companyId: 'sbb', role: 'Head of IAM', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }],
			projects: [{ projectId: 'p1', role: 'Sponsor', side: 'client' }],
			tags: ['decision-maker'],
			relationshipType: 'client',
			closeness: 4,
			met: { date: fuzzyFromInput('day', '2022-04-21'), place: 'Bern', occasion: 'RFP orals', introducedBy: 'lena' },
			lastContactAt: '2025-01-10'
		}),
		contact('tom', {
			name: { given: 'Thomas', family: 'Lindqvist', display: '' },
			employment: [{ companyId: 'zurich', role: 'Recruiter', from: null, to: null, ended: true, reportsTo: null, dottedTo: [], level: '' }],
			tags: ['recruiter'],
			relationshipType: 'recruiter',
			closeness: 1,
			status: 'dormant',
			lastContactAt: null
		}),
		contact('old', { name: { given: 'Archie', family: 'Old', display: '' }, archived: true, tags: ['iam'] })
	],
	events: [
		{ _id: 'e1', title: 'Fondue with the SBB team', type: 'meal', description: 'Christmas cookies', date: fuzzyFromInput('day', '2023-12-14'), location: 'Bern', companyId: null, projectId: 'p1', contactIds: ['lena', 'beat'], tags: [], photos: [] },
		{ _id: 'e2', title: 'Recruiter call', type: 'call', description: '', date: fuzzyFromInput('day', '2025-06-03'), location: '', companyId: null, projectId: null, contactIds: ['tom'], tags: [], photos: [] }
	]
};

const docs = buildDocs(index);
const now = new Date('2026-11-29T12:00:00Z');
const slugs = index.attributes.map((a) => attrSlug(a.label));
const q = (query: string) =>
	search(docs, { ...emptyFilters(), q: query }, now, parseQuery(query, S, slugs))
		.map((h) => h.doc.contact._id)
		.sort();

describe('lexer and parser', () => {
	it('keeps quoted values whole and splits operators', () => {
		expect(lex('client:"zurich insurance" -#x (a|b)').map((t) => [t.t, t.text])).toEqual([
			['word', 'client:"zurich insurance"'],
			['not', '-'],
			['word', '#x'],
			['(', '('],
			['word', 'a'],
			['or', '|'],
			['word', 'b'],
			[')', ')']
		]);
	});
	it('warns about unknown fields and bad flags, and searches them as text', () => {
		const p = parseQuery('colour:red has:wings', S);
		expect(p.warnings.map((w) => w.kind)).toEqual(['unknown_field', 'bad_value']);
	});
	it('warns about unbalanced parentheses', () => {
		expect(parseQuery('(a b', S).warnings[0].kind).toBe('unbalanced');
	});
	it('ignores a field still being typed', () => {
		expect(parseQuery('company:', S).root).toBeNull();
	});
});

describe('free text', () => {
	it('stays fuzzy and needs every word', () => {
		expect(q('lena brunr')).toEqual(['lena']);
		expect(q('lena zimmermann')).toEqual([]);
	});
	it('phrases match words in order', () => {
		expect(q('"green scarf"')).toEqual(['lena']);
		expect(q('"scarf green"')).toEqual([]);
	});
});

describe('fields', () => {
	it('company (ever) vs works (now)', () => {
		expect(q('company:zurich')).toEqual(['tom']);
		expect(q('works:zurich')).toEqual([]);
		expect(q('company:CFF')).toEqual(['beat']);
	});
	it('text fields only look at their own field', () => {
		expect(q('looks:scarf')).toEqual(['lena']);
		expect(q('notes:scarf')).toEqual([]);
		expect(q('city:zurich')).toEqual(['lena']);
		expect(q('met:orals')).toEqual(['beat']);
		expect(q('event:fondue')).toEqual(['beat', 'lena']);
		expect(q('via:lena')).toEqual(['beat']);
		expect(q('role:sponsor')).toEqual(['beat']);
	});
	it('tags: exact, prefix, list, #shorthand; archived hidden unless asked', () => {
		expect(q('#iam')).toEqual(['lena']);
		expect(q('tag:dec*')).toEqual(['beat']);
		expect(q('#recruiter,running')).toEqual(['lena', 'tom']);
		expect(q('#iam is:archived')).toEqual(['old']);
	});
	it('enums accept keys and labels in either language', () => {
		expect(q('rel:colleague')).toEqual(['lena']);
		expect(q('rel:kollege')).toEqual(['lena']);
		expect(q('status:ruhend')).toEqual(['tom']);
		expect(q('type:meal')).toEqual(['beat', 'lena']);
		expect(q('type:anruf')).toEqual(['tom']);
	});
	it('numbers compare', () => {
		expect(q('close>=4')).toEqual(['beat', 'lena']);
		expect(q('close:<2')).toEqual(['tom']);
		expect(q('close:5')).toEqual(['lena']);
	});
	it('custom attributes by slug', () => {
		expect(q('dietary_needs:vegetarian')).toEqual(['lena']);
	});
	it('flags', () => {
		expect(q('has:email')).toEqual(['lena']);
		expect(q('has:project')).toEqual(['beat', 'lena']);
		expect(q('is:me')).toEqual(['beat', 'lena']);
		expect(q('is:overdue')).toEqual(['beat', 'tom']);
	});
});

describe('projects', () => {
	it('client, topic and side hold on the same project', () => {
		expect(q('client:sbb')).toEqual(['beat', 'lena']);
		expect(q('client:sbb side:firm')).toEqual(['lena']);
		expect(q('client:sbb topic:pam')).toEqual([]);
		expect(q('client:zurich topic:pam')).toEqual(['lena']);
		expect(q('topic:iam side:kunde')).toEqual(['beat']);
		expect(q('project:orion')).toEqual(['beat', 'lena']);
	});
	it('free text reaches project names, clients and topics', () => {
		expect(q('sbb iam')).toEqual(['beat', 'lena']);
	});
});

describe('boolean logic', () => {
	it('OR, NOT, grouping', () => {
		expect(q('#recruiter OR #decision-maker')).toEqual(['beat', 'tom']);
		expect(q('#recruiter | #decision-maker')).toEqual(['beat', 'tom']);
		expect(q('-#recruiter')).toEqual(['beat', 'lena']);
		expect(q('NOT rel:client close>=4')).toEqual(['lena']);
		expect(q('(client:sbb OR company:zurich) -side:client')).toEqual(['lena', 'tom']);
	});
});

describe('dates', () => {
	it('parses years, months, days, ranges and durations', () => {
		expect(parseDateValue('2024')).toEqual({ start: '2024-01-01', end: '2024-12-31', ago: false });
		expect(parseDateValue('2024-2')).toEqual({ start: '2024-02-01', end: '2024-02-29', ago: false });
		expect(parseDateValue('2023..2024')).toEqual({ start: '2023-01-01', end: '2024-12-31', ago: false });
		expect(parseDateValue('6m', now)).toEqual({ start: '2026-05-29', end: '2026-05-29', ago: true });
		expect(parseDateValue('banana')).toBeNull();
	});
	it('met/when overlap and compare', () => {
		expect(q('met:2021')).toEqual(['lena']);
		expect(q('met>2021')).toEqual(['beat']);
		expect(q('when:2023-12')).toEqual(['beat', 'lena']);
		expect(q('when:2025..')).toEqual(['tom']);
	});
	it('next to type:, when: and event: mean the same event', () => {
		expect(q('type:meal when:2023')).toEqual(['beat', 'lena']);
		expect(q('type:meal when:2025')).toEqual([]);
		expect(q('type:call event:recruiter when:2025')).toEqual(['tom']);
	});
	it('last contact by duration: > = longer ago (never counts)', () => {
		expect(q('last>6m')).toEqual(['beat', 'tom']);
		expect(q('last<2m')).toEqual(['lena']);
		expect(q('last<2026')).toEqual(['beat', 'tom']);
	});
});

describe('autocomplete', () => {
	const vocab = buildVocab(index, attrSlug);
	const describe_ = (k: string) => k;
	const label = (_d: unknown, v: string) => v;
	const sug = (text: string, caret = text.length) => suggest(text, caret, S, vocab, describe_, label);

	it('offers fields for a bare word', () => {
		const r = sug('cli');
		expect(r.items[0]).toMatchObject({ insert: 'client:', more: true });
	});
	it('offers values after a field, quoting names with spaces', () => {
		const r = sug('client:zu');
		expect(r.items.map((i) => i.insert)).toEqual(['client:"Zurich Insurance" ']);
		expect(r.from).toBe(0);
	});
	it('completes the last item of a comma list and #tags', () => {
		expect(sug('topic:iam,cl').items[0].insert).toBe('topic:iam,cloud ');
		expect(sug('#run').items[0].insert).toBe('#running ');
	});
	it('works mid-query and keeps a leading minus', () => {
		const text = 'lena -#rec more';
		const r = sug(text, 'lena -#rec'.length);
		expect(r.items[0].insert).toBe('#recruiter ');
		expect(text.slice(0, r.from)).toBe('lena -');
	});
	it('offers custom attributes and their fields', () => {
		expect(sug('diet').items.some((i) => i.insert === 'dietary_needs:')).toBe(true);
	});
	it('suggests values directly from a bare word', () => {
		expect(sug('orio').items.some((i) => i.insert === 'project:"Identity Programme" ')).toBe(false);
		expect(sug('ident').items.some((i) => i.insert === 'project:"Identity Programme" ')).toBe(true);
	});
});

describe('tag colours', () => {
	it('are stable and spread out', () => {
		expect(tagHue('IAM')).toBe(tagHue('iam'));
		const hues = new Set(['iam', 'pam', 'cloud', 'investor', 'recruiter', 'running', 'mentor', 'finma'].map(tagHue));
		expect(hues.size).toBe(8);
	});
});
