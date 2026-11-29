import { describe, expect, it } from 'vitest';
import { parseQuery, rank, suggest, type QuerySchema, type Subject } from './query';
import { COMPANY_SCHEMA, EVENT_SCHEMA, PROJECT_SCHEMA, buildCompanySubjects, buildEventSubjects, buildProjectSubjects, buildVocab } from './schemas';
import { attrSlug } from './search';
import { emptyContactInput, type ContactDTO, type MementoIndex } from './types';
import { fuzzyFromInput } from './fuzzyDate';

const contact = (id: string, over: Partial<ContactDTO>) =>
	({ ...emptyContactInput(), _id: id, photos: [], employment: [], projects: [], lastContactAt: null, createdAt: '', updatedAt: '', ...over }) as ContactDTO;
const co = (id: string, name: string, over = {}) => ({ _id: id, name, aliases: [], website: '', industry: '', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '', ...over });

const index: MementoIndex = {
	companies: [
		co('sbb', 'SBB', { aliases: ['CFF'], industry: 'Transport', tags: ['client'], icon: 'x.webp' }),
		co('ubs', 'UBS', { industry: 'Banking', tags: ['client', 'finma'] }),
		co('firm', 'Halden & Partner', { industry: 'Consulting' })
	],
	projects: [
		{ _id: 'p1', name: 'Identity Programme', aliases: ['Orion'], clientId: 'sbb', topics: ['iam'], period: fuzzyFromInput('year', '2023'), status: 'done', location: 'Bern', notes: '', me: { involved: true, role: 'Lead' } },
		{ _id: 'p2', name: 'JML Redesign', aliases: [], clientId: 'ubs', topics: ['iam', 'jml'], period: fuzzyFromInput('year', '2025'), status: 'active', location: '', notes: '', me: { involved: false, role: '' } }
	],
	attributes: [],
	contacts: [
		contact('lena', { name: { given: 'Lena', family: 'Brunner', display: '' }, employment: [{ companyId: 'firm', role: 'Manager', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }], projects: [{ projectId: 'p1', role: 'Architect', side: 'firm' }, { projectId: 'p2', role: 'Lead', side: 'firm' }] }),
		contact('beat', { name: { given: 'Beat', family: 'Zimmermann', display: '' }, employment: [{ companyId: 'sbb', role: 'Head of IAM', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }], projects: [{ projectId: 'p1', role: 'Sponsor', side: 'client' }] }),
		contact('hannah', { name: { given: 'Hannah', family: 'Weber', display: '' }, employment: [{ companyId: 'ubs', role: 'MD', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }], projects: [{ projectId: 'p2', role: 'Sponsor', side: 'client' }] })
	],
	events: [
		{ _id: 'e1', title: 'Fondue with the team', type: 'meal', description: 'Christmas cookies', date: fuzzyFromInput('day', '2023-12-14'), location: 'Bern', companyId: null, projectId: 'p1', contactIds: ['lena', 'beat'], tags: ['team'], photos: [] },
		{ _id: 'e2', title: 'Steerco', type: 'meeting', description: '', date: fuzzyFromInput('day', '2025-01-25'), location: 'Zürich', companyId: 'ubs', projectId: 'p2', contactIds: ['hannah', 'lena'], tags: ['steerco'], photos: [] },
		{ _id: 'e3', title: 'Coffee', type: 'meal', description: '', date: fuzzyFromInput('day', '2025-02-11'), location: '', companyId: 'ubs', projectId: null, contactIds: ['hannah'], tags: [], photos: [] }
	]
};

const now = new Date('2026-11-29T12:00:00Z');
function run<T extends Subject>(schema: QuerySchema, subjects: T[], id: (s: T) => string) {
	return (q: string) => rank(subjects, parseQuery(q, schema), now).map((r) => id(r.item)).sort();
}

describe('companies', () => {
	const q = run(COMPANY_SCHEMA, buildCompanySubjects(index), (s) => s.company._id);
	it('fields, tags and flags', () => {
		expect(q('industry:bank*')).toEqual(['ubs']);
		expect(q('#client')).toEqual(['sbb', 'ubs']);
		expect(q('#finma OR industry:consulting')).toEqual(['firm', 'ubs']);
		expect(q('has:logo')).toEqual(['sbb']);
		expect(q('-has:projects')).toEqual(['firm']);
		expect(q('people:lena')).toEqual(['firm']);
		expect(q('cff')).toEqual(['sbb']);
	});
	it('project fields hold on the same project', () => {
		expect(q('topic:iam')).toEqual(['sbb', 'ubs']);
		expect(q('topic:iam status:active')).toEqual(['ubs']);
		expect(q('topic:jml status:done')).toEqual([]);
	});
	it('events: type joins when on the same event', () => {
		expect(q('type:meal')).toEqual(['sbb', 'ubs']);
		expect(q('type:meal when:2023')).toEqual(['sbb']);
		expect(q('when:2025')).toEqual(['ubs']);
	});
});

describe('projects', () => {
	const q = run(PROJECT_SCHEMA, buildProjectSubjects(index), (s) => s.project._id);
	it('client, topic (#), status, period, me', () => {
		expect(q('client:cff')).toEqual(['p1']);
		expect(q('#jml')).toEqual(['p2']);
		expect(q('status:laufend')).toEqual(['p2']);
		expect(q('period<2024')).toEqual(['p1']);
		expect(q('is:me')).toEqual(['p1']);
	});
	it('member, side and role hold on the same member', () => {
		expect(q('member:lena')).toEqual(['p1', 'p2']);
		expect(q('member:hannah side:client')).toEqual(['p2']);
		expect(q('member:lena side:client')).toEqual([]);
		expect(q('member:lena role:architect')).toEqual(['p1']);
	});
	it('me is a member of the projects I was on, with my role', () => {
		expect(q('member:me')).toEqual(['p1']);
		expect(q('member:ich role:lead')).toEqual(['p1']);
		expect(q('member:me role:architect')).toEqual([]);
		expect(q('-member:me')).toEqual(['p2']);
	});
});

describe('events', () => {
	const q = run(EVENT_SCHEMA, buildEventSubjects(index), (s) => s.event._id);
	it('type, when, with, place, company, project, client, tags, flags', () => {
		expect(q('type:meal')).toEqual(['e1', 'e3']);
		expect(q('type:meal when:2025')).toEqual(['e3']);
		expect(q('with:beat')).toEqual(['e1']);
		expect(q('place:zurich')).toEqual(['e2']);
		expect(q('company:ubs')).toEqual(['e2', 'e3']);
		expect(q('client:sbb')).toEqual(['e1']);
		expect(q('client:ubs')).toEqual(['e2', 'e3']);
		expect(q('project:orion')).toEqual(['e1']);
		expect(q('#steerco')).toEqual(['e2']);
		expect(q('-has:project')).toEqual(['e3']);
		expect(q('when>2y')).toEqual(['e1']);
		expect(q('when<2y')).toEqual(['e2', 'e3']);
		expect(q('cookies')).toEqual(['e1']);
		expect(q('with:me')).toEqual(['e1', 'e2', 'e3']);
		expect(q('with:me with:beat')).toEqual(['e1']);
	});
	it('reports fields of other lists as unknown here', () => {
		expect(parseQuery('looks:tall', EVENT_SCHEMA).warnings[0]).toMatchObject({ kind: 'unknown_field', text: 'looks' });
	});
	it('suggests its own fields and values', () => {
		const vocab = buildVocab(index, attrSlug);
		const s = suggest('wi', 2, EVENT_SCHEMA, vocab, (k) => k, (_d, v) => v);
		expect(s.items[0].insert).toBe('with:');
		expect(suggest('with:ha', 7, EVENT_SCHEMA, vocab, (k) => k, (_d, v) => v).items[0].insert).toBe('with:"Hannah Weber" ');
	});
});
