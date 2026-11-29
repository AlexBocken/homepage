import { describe, expect, it } from 'vitest';
import { buildDocs, editDistance, emptyFilters, filtersFromParams, filtersToParams, fold, search, tokenScore } from './search';
import { emptyContactInput, type ContactDTO, type MementoIndex } from './types';
import { fuzzyFromInput } from './fuzzyDate';

function contact(id: string, over: Partial<ContactDTO>): ContactDTO {
	const base = emptyContactInput();
	return {
		...base,
		_id: id,
		photos: [],
		employment: [],
		lastContactAt: null,
		createdAt: '',
		updatedAt: '',
		...over
	} as ContactDTO;
}

const index: MementoIndex = {
	companies: [{ _id: 'co1', name: 'Roche', aliases: ['F. Hoffmann-La Roche'], website: '', industry: 'Pharma', location: 'Basel', notes: '', tags: [], image: '', icon: '', iconDark: '' }],
	projects: [],
	attributes: [{ _id: 'at1', label: 'Diet', kind: 'select', options: ['vegetarian', 'vegan'] }],
	contacts: [
		contact('c1', {
			name: { given: 'Stéphanie', family: 'Müller', display: '' },
			employment: [{ companyId: 'co1', role: 'Head of Data', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }],
			appearance: { ageRange: '40s', height: 'tall', build: '', hair: 'red curly', eyes: '', glasses: 'always', facialHair: '', recogniseBy: 'always wears a green scarf' },
			location: { city: 'Basel', country: 'Switzerland' },
			nationality: ['French'],
			tags: ['investor', 'zurich'],
			custom: [{ defId: 'at1', value: 'vegetarian' }],
			lastContactAt: '2024-01-10'
		}),
		contact('c2', {
			name: { given: 'Jan', family: 'Novak', display: '' },
			tags: ['zurich'],
			employment: [{ companyId: 'co1', role: 'Intern', from: null, to: null, ended: true, reportsTo: null, dottedTo: [], level: '' }],
			lastContactAt: '2026-10-01'
		}),
		contact('c3', { name: { given: 'Archie', family: 'Old', display: '' }, archived: true })
	],
	events: [
		{ _id: 'e1', title: 'Wine startup dinner', type: 'meal', description: 'Talked about natural wine imports', date: fuzzyFromInput('month', '2025-03'), location: 'Lisbon', companyId: null, projectId: null, contactIds: ['c2'], tags: [], photos: [] }
	]
};
const docs = buildDocs(index);
const now = new Date('2026-11-29T12:00:00Z');
const ids = (f: Partial<ReturnType<typeof emptyFilters>>) => search(docs, { ...emptyFilters(), ...f }, now).map((h) => h.doc.contact._id);

describe('text helpers', () => {
	it('folds diacritics and punctuation', () => {
		expect(fold('Stéphanie Müller-Lüdenscheid')).toBe('stephanie muller ludenscheid');
	});
	it('bounded edit distance', () => {
		expect(editDistance('mueller', 'muller', 2)).toBe(1);
		expect(editDistance('abc', 'xyzabc', 1)).toBe(2);
	});
	it('token scoring tiers', () => {
		expect(tokenScore('jan', 'jan')).toBe(1);
		expect(tokenScore('ste', 'stephanie')).toBe(0.8);
		expect(tokenScore('muler', 'muller')).toBeGreaterThan(0);
		expect(tokenScore('ab', 'xy')).toBe(0);
	});
});

describe('search', () => {
	it('finds half-remembered names fuzzily and across diacritics', () => {
		expect(ids({ q: 'stefanie' })).toEqual(['c1']);
		expect(ids({ q: 'muller' })).toEqual(['c1']);
	});
	it('matches appearance, company aliases and event text, with a snippet', () => {
		expect(ids({ q: 'tall red basel' })).toEqual(['c1']);
		expect(ids({ q: 'hoffmann' }).sort()).toEqual(['c1', 'c2']);
		const hit = search(docs, { ...emptyFilters(), q: 'wine lisbon' }, now)[0];
		expect(hit.doc.contact._id).toBe('c2');
		expect(hit.snippet?.field).toBe('events');
	});
	it('requires every query token to match', () => {
		expect(ids({ q: 'jan scarf' })).toEqual([]);
	});
	it('hides archived unless asked', () => {
		expect(ids({ q: 'archie' })).toEqual([]);
		expect(ids({ q: 'archie', archived: true })).toEqual(['c3']);
	});
	it('without a query lists by most recent contact', () => {
		expect(ids({})).toEqual(['c2', 'c1']);
	});
});

describe('facets', () => {
	it('tags: all / any / not', () => {
		expect(ids({ tags: ['investor', 'zurich'] })).toEqual(['c1']);
		expect(ids({ tags: ['investor', 'zurich'], tagMode: 'any' })).toEqual(['c2', 'c1']);
		expect(ids({ tags: ['zurich'], notTags: ['investor'] })).toEqual(['c2']);
	});
	it('works at vs worked at', () => {
		expect(ids({ company: 'co1', companyMode: 'current' })).toEqual(['c1']);
		expect(ids({ company: 'co1', companyMode: 'ever' })).toEqual(['c2', 'c1']);
	});
	it('event date window overlaps fuzzy dates, and event type', () => {
		expect(ids({ from: '2025-01-01', to: '2025-12-31' })).toEqual(['c2']);
		expect(ids({ eventType: 'meal' })).toEqual(['c2']);
		expect(ids({ eventType: 'call' })).toEqual([]);
	});
	it('stale contacts and custom attributes', () => {
		expect(ids({ staleMonths: 12 })).toEqual(['c1']);
		expect(ids({ custom: { at1: 'vegetarian' } })).toEqual(['c1']);
		expect(ids({ nationality: 'french', country: 'switzerland' })).toEqual(['c1']);
	});
	it('URL round-trip', () => {
		const f = { ...emptyFilters(), q: 'x', tags: ['a', 'b'], notTags: ['c'], company: 'co1', companyMode: 'current' as const, staleMonths: 6, custom: { at1: 'vegan' }, archived: true };
		expect(filtersFromParams(filtersToParams(f))).toEqual(f);
	});
});

describe('projects', () => {
	const pIndex: MementoIndex = {
		companies: [
			{ _id: 'sbb', name: 'SBB', aliases: ['CFF'], website: '', industry: 'Transport', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' },
			{ _id: 'ubs', name: 'UBS', aliases: [], website: '', industry: 'Banking', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' }
		],
		projects: [
			{ _id: 'p1', name: 'Identity Programme', aliases: ['Orion'], clientId: 'sbb', topics: ['iam', 'sailpoint'], period: null, status: 'done', location: '', notes: '', me: { involved: true, role: '' } },
			{ _id: 'p2', name: 'Cloud landing zone', aliases: [], clientId: 'ubs', topics: ['cloud'], period: null, status: 'active', location: '', notes: '', me: { involved: false, role: '' } }
		],
		attributes: [],
		events: [],
		contacts: [
			contact('lena', { name: { given: 'Lena', family: 'Brunner', display: '' }, projects: [{ projectId: 'p1', role: 'Lead architect', side: 'firm' }] }),
			contact('beat', { name: { given: 'Beat', family: 'Zimmermann', display: '' }, projects: [{ projectId: 'p1', role: 'Sponsor', side: 'client' }] }),
			contact('marco', { name: { given: 'Marco', family: 'Rossi', display: '' }, projects: [{ projectId: 'p2', role: '', side: 'firm' }] })
		]
	};
	const pDocs = buildDocs(pIndex);
	const pIds = (f: Partial<ReturnType<typeof emptyFilters>>) =>
		search(pDocs, { ...emptyFilters(), ...f }, now)
			.map((h) => h.doc.contact._id)
			.sort();

	it('searches client, topic, code name and role across projects', () => {
		expect(pIds({ q: 'sbb iam' })).toEqual(['beat', 'lena']);
		expect(pIds({ q: 'cff' })).toEqual(['beat', 'lena']);
		expect(pIds({ q: 'orion architect' })).toEqual(['lena']);
		expect(pIds({ q: 'cloud' })).toEqual(['marco']);
		const hit = search(pDocs, { ...emptyFilters(), q: 'iam' }, now)[0];
		expect(hit.snippet?.field).toBe('projects');
	});
	it('client, topic and side must hold on the same project', () => {
		expect(pIds({ client: 'sbb' })).toEqual(['beat', 'lena']);
		expect(pIds({ client: 'sbb', side: 'firm' })).toEqual(['lena']);
		expect(pIds({ topic: 'iam', side: 'client' })).toEqual(['beat']);
		expect(pIds({ client: 'ubs', topic: 'iam' })).toEqual([]);
		expect(pIds({ project: 'p2' })).toEqual(['marco']);
	});
	it('URL round-trip with project filters', () => {
		const f = { ...emptyFilters(), client: 'sbb', topic: 'iam', project: 'p1', side: 'firm' };
		expect(filtersFromParams(filtersToParams(f))).toEqual(f);
	});
});
