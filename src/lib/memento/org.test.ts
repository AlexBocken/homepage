import { describe, expect, it } from 'vitest';
import { companyOrg, orgAround, orgNames } from './org';
import { attrSlug, buildDocs, emptyFilters, search } from './search';
import { parseQuery } from './query';
import { CONTACT_SCHEMA } from './schemas';
import { emptyContactInput, type ContactDTO, type Employment, type MementoIndex } from './types';

const job = (companyId: string, role: string, reportsTo: string | null = null, level: Employment['level'] = '', dottedTo: string[] = [], ended = false): Employment => ({
	companyId, role, from: null, to: null, ended, reportsTo, dottedTo, level
});
const p = (id: string, given: string, employment: Employment[], over: Partial<ContactDTO> = {}) =>
	({ ...emptyContactInput(), _id: id, name: { given, family: '', display: '' }, photos: [], employment, projects: [], lastContactAt: null, createdAt: '', updatedAt: '', ...over }) as ContactDTO;

const contacts = [
	p('petra', 'Petra', [job('sbb', 'CIO', null, 'exec')], { stub: true }),
	p('beat', 'Beat', [job('sbb', 'Head of IAM', 'petra', 'head', ['marc'])]),
	p('marc', 'Marc', [job('sbb', 'CISO', 'petra', 'head')], { stub: true }),
	p('claudia', 'Claudia', [job('sbb', 'PO', 'beat', 'manager')]),
	p('stefan', 'Stefan', [job('sbb', 'Engineer', 'beat', 'specialist')]),
	p('luca', 'Luca', [job('sbb', 'Analyst')]),
	// Moved on: the old SBB line stays in history, the current job is elsewhere.
	p('samuel', 'Samuel', [job('sbb', 'Architect', 'petra', 'manager', [], true), job('swisscom', 'Lead Architect', 'reto', 'manager')]),
	p('reto', 'Reto', [job('swisscom', 'Head', null, 'head')])
];

describe('companyOrg', () => {
	const org = companyOrg(contacts, 'sbb');
	it('builds the tree from current jobs, senior first, and keeps loose people apart', () => {
		expect(org.roots.map((r) => r.contact._id)).toEqual(['petra']);
		expect(org.roots[0].children.map((c) => c.contact._id)).toEqual(['beat', 'marc']);
		expect(org.nodes.get('beat')!.children.map((c) => c.contact._id)).toEqual(['claudia', 'stefan']);
		expect(org.nodes.get('beat')!.dotted.map((c) => c._id)).toEqual(['marc']);
		expect(org.roots[0].size).toBe(4);
		expect(org.unplaced.map((n) => n.contact._id)).toEqual(['luca']);
		expect(org.nodes.has('samuel')).toBe(false);
	});
	it('survives a loop in the data', () => {
		const loop = [p('a', 'A', [job('x', '', 'b')]), p('b', 'B', [job('x', '', 'a')])];
		const o = companyOrg(loop, 'x');
		expect(o.nodes.size).toBe(2);
	});
});

describe('orgAround', () => {
	it('manager, chain, peers, reports and dotted lines per current job', () => {
		const [v] = orgAround(contacts, 'beat');
		expect(v.manager?._id).toBe('petra');
		expect(v.peers.map((c) => c._id)).toEqual(['marc']);
		expect(v.reports.map((c) => c._id)).toEqual(['claudia', 'stefan']);
		expect(v.dotted.map((c) => c._id)).toEqual(['marc']);
		expect(orgAround(contacts, 'marc')[0].dottedFrom.map((c) => c._id)).toEqual(['beat']);
		expect(orgAround(contacts, 'claudia')[0].chain.map((c) => c._id)).toEqual(['beat', 'petra']);
		expect(orgAround(contacts, 'samuel').map((v) => v.job.companyId)).toEqual(['swisscom']);
	});
	it('two current jobs at one company: one view (the page keys views by company)', () => {
		const twoHats = contacts.map((c) =>
			c._id === 'beat' ? { ...c, employment: [job('sbb', 'Board member'), job('sbb', 'Head of IAM', 'petra', 'head'), job('swisscom', 'Advisor', 'reto')] } : c
		);
		const views = orgAround(twoHats, 'beat');
		expect(views.map((v) => v.job.companyId)).toEqual(['sbb', 'swisscom']);
		expect(views[0].job.role).toBe('Head of IAM');
		expect(views[0].reports.map((c) => c._id)).toEqual(['claudia', 'stefan']);
	});
	it('names for search', () => {
		const n = orgNames(contacts).get('claudia')!;
		expect(n).toEqual({ managers: ['Beat'], above: ['Beat', 'Petra'], peers: ['Stefan'], dotted: [] });
	});
});

describe('org in the query language', () => {
	const index: MementoIndex = { contacts, companies: [], projects: [], events: [], attributes: [] };
	const docs = buildDocs(index);
	const q = (query: string) =>
		search(docs, { ...emptyFilters(), q: query }, new Date('2026-11-29'), parseQuery(query, CONTACT_SCHEMA, index.attributes.map((a) => attrSlug(a.label))))
			.map((h) => h.doc.contact._id)
			.sort();
	it('reports, under, peer, dotted, level; placeholders only when asked', () => {
		expect(q('reports:beat')).toEqual(['claudia', 'stefan']);
		expect(q('under:petra')).toEqual(['beat', 'claudia', 'stefan']);
		expect(q('peer:claudia')).toEqual(['stefan']);
		expect(q('dotted:marc')).toEqual(['beat']);
		expect(q('level:head')).toEqual(['beat', 'reto']);
		expect(q('is:stub')).toEqual(['marc', 'petra']);
		expect(q('level:head is:stub')).toEqual(['marc']);
		expect(q('')).not.toContain('petra');
	});
});
