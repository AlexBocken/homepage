import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { SAME_ORIGIN } from '../helpers/api';

// Per-user isolation: two `memento_users` members (`full` and `anna`) share the
// gate but must never see, touch or reference each other's records. Every
// foreign id answers 404 (reads/writes by id) or 400 (as a cross-reference),
// never the data — and never a 403 that would confirm the record exists.

const BASE = 'http://localhost:4173';
// 1×1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function as(role: string): Promise<APIRequestContext> {
	return request.newContext({ baseURL: BASE, extraHTTPHeaders: SAME_ORIGIN, storageState: storageStateFor(role) });
}

test.describe.configure({ mode: 'serial' });

let a: APIRequestContext;
let b: APIRequestContext;
const stamp = Date.now();
const ids = { contact: '', company: '', event: '', photo: '', project: '', logo: '', followUp: '', report: '' };
// The smallest file the report upload accepts (it checks the %PDF- magic; e2e reads in dry-run mode).
const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');
// A tiny SVG logo: uploaded as markup, stored and served only as webp.
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="8" fill="#5E81AC"/></svg>');

test.beforeAll(async () => {
	a = await as('full');
	b = await as('anna');
	const proj = await a.post('/api/memento/projects', {
		data: { name: `IsoProject ${stamp}`, clientName: `IsoClient ${stamp}`, topics: [`isotopic-${stamp}`] }
	});
	expect(proj.status()).toBe(201);
	ids.project = (await proj.json())._id;
	const created = await a.post('/api/memento/contacts', {
		data: {
			name: { given: `Iso${stamp}`, family: 'Private' },
			employment: [{ companyName: `IsoCo ${stamp}`, role: 'Secret role' }],
			tags: [`iso-${stamp}`],
			projects: [{ projectId: ids.project, role: 'Secret project role', side: 'firm' }],
			notes: 'only for A'
		}
	});
	expect(created.status()).toBe(201);
	const contact = await created.json();
	ids.contact = contact._id;
	ids.company = contact.employment[0].companyId;

	const ev = await a.post('/api/memento/events', { data: { title: `Iso dinner ${stamp}`, type: 'meal', contactIds: [ids.contact] } });
	expect(ev.status()).toBe(201);
	ids.event = (await ev.json())._id;

	const up = await a.post(`/api/memento/contacts/${ids.contact}/photos`, {
		multipart: { image: { name: 'p.png', mimeType: 'image/png', buffer: PNG } }
	});
	expect(up.status()).toBe(201);
	ids.photo = (await up.json()).photos[0].file;

	const logo = await a.post(`/api/memento/companies/${ids.company}/media`, {
		multipart: { slot: 'icon', image: { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: SVG } }
	});
	expect(logo.status()).toBe(201);
	ids.logo = (await logo.json()).icon;

	const fu = await a.post('/api/memento/followups', { data: { title: `Iso follow-up ${stamp}`, contactIds: [ids.contact] } });
	expect(fu.status()).toBe(201);
	ids.followUp = (await fu.json())._id;
	expect(ids.logo).toMatch(/\.webp$/);

	const rep = await a.post('/api/memento/reports', {
		multipart: { companyId: ids.company, kind: 'annual', year: '2025', file: { name: `iso-report-${stamp}.pdf`, mimeType: 'application/pdf', buffer: PDF } }
	});
	expect(rep.status()).toBe(201);
	ids.report = (await rep.json())._id;
});

test.afterAll(async () => {
	await a.delete(`/api/memento/contacts/${ids.contact}`);
	await a.delete(`/api/memento/companies/${ids.company}`);
	const p = await (await a.get(`/api/memento/projects/${ids.project}`)).json().catch(() => null);
	await a.delete(`/api/memento/projects/${ids.project}`);
	if (p?.clientId) await a.delete(`/api/memento/companies/${p.clientId}`);
	await a.dispose();
	await b.dispose();
});

test('owner sees their own records', async () => {
	const idx = await (await a.get('/api/memento/index')).json();
	expect(idx.contacts.some((c: { _id: string }) => c._id === ids.contact)).toBe(true);
	expect((await a.get(`/api/memento/photos/${ids.photo}`)).status()).toBe(200);
	const logo = await a.get(`/api/memento/photos/${ids.logo}`);
	expect(logo.status()).toBe(200);
	expect(logo.headers()['content-type']).toBe('image/webp');
});

test("the other user's index holds none of it", async () => {
	const res = await b.get('/api/memento/index');
	expect(res.status()).toBe(200);
	const text = await res.text();
	for (const needle of [ids.contact, ids.company, ids.event, ids.photo, ids.project, ids.logo, `Iso${stamp}`, `IsoCo ${stamp}`, `iso-${stamp}`, `IsoProject ${stamp}`, `IsoClient ${stamp}`, `isotopic-${stamp}`]) {
		expect(text).not.toContain(needle);
	}
});

test('reads and writes by id answer 404', async () => {
	expect((await b.get(`/api/memento/contacts/${ids.contact}`)).status()).toBe(404);
	expect((await b.put(`/api/memento/contacts/${ids.contact}`, { data: { name: { given: 'Hijack' } } })).status()).toBe(404);
	expect((await b.delete(`/api/memento/contacts/${ids.contact}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/companies/${ids.company}`)).status()).toBe(404);
	expect((await b.put(`/api/memento/companies/${ids.company}`, { data: { name: 'Hijack' } })).status()).toBe(404);
	expect((await b.delete(`/api/memento/companies/${ids.company}`)).status()).toBe(404);
	expect((await b.put(`/api/memento/events/${ids.event}`, { data: { title: 'x', contactIds: [] } })).status()).toBe(404);
	expect((await b.delete(`/api/memento/events/${ids.event}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/events/${ids.event}`)).status()).toBe(404);
	expect((await b.patch(`/api/memento/followups/${ids.followUp}`, { data: { done: true } })).status()).toBe(404);
	// A face from A's event photo (A has none on this event, so any file name will do).
	expect(
		(await b.post(`/api/memento/events/${ids.event}/photos/${ids.photo}/face`, { data: { contactId: ids.contact, box: { x: 0, y: 0, w: 1, h: 1 } } })).status()
	).toBe(404);
	expect((await b.put(`/api/memento/followups/${ids.followUp}`, { data: { title: 'x', contactIds: [] } })).status()).toBe(404);
	expect((await b.delete(`/api/memento/followups/${ids.followUp}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/contacts/${ids.contact}/vcard`)).status()).toBe(404);
	expect(await (await b.get('/api/memento/export.vcf')).text()).not.toContain(`Iso${stamp}`);
	expect(JSON.stringify(await (await b.get('/api/memento/followups')).json())).not.toContain(ids.followUp);
	expect(
		(await b.post(`/api/memento/events/${ids.event}/photos`, { multipart: { image: { name: 'p.png', mimeType: 'image/png', buffer: PNG } } })).status()
	).toBe(404);
	expect((await b.post(`/api/memento/contacts/${ids.contact}/nudge`, { data: { action: 'snooze', days: 7 } })).status()).toBe(404);
	expect((await b.post(`/api/memento/contacts/${ids.contact}/nudge`, { data: { action: 'logged' } })).status()).toBe(404);
	expect((await b.get(`/memento/events/${ids.event}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/photos/${ids.photo}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/photos/${ids.logo}`)).status()).toBe(404);
	expect(
		(await b.post(`/api/memento/companies/${ids.company}/media`, { multipart: { slot: 'icon', image: { name: 'x.svg', mimeType: 'image/svg+xml', buffer: SVG } } })).status()
	).toBe(404);
	expect((await b.delete(`/api/memento/companies/${ids.company}/media/icon`)).status()).toBe(404);
	expect((await b.patch(`/api/memento/contacts/${ids.contact}/photos/${ids.photo}`, { data: { isPrimary: true } })).status()).toBe(404);
	expect((await b.get(`/memento/c/${ids.contact}`)).status()).toBe(404);
	expect((await b.get(`/memento/companies/${ids.company}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/projects/${ids.project}`)).status()).toBe(404);
	expect((await b.put(`/api/memento/projects/${ids.project}`, { data: { name: 'Hijack' } })).status()).toBe(404);
	expect((await b.delete(`/api/memento/projects/${ids.project}`)).status()).toBe(404);
	expect((await b.get(`/memento/projects/${ids.project}`)).status()).toBe(404);
	expect((await b.put(`/api/memento/projects/${ids.project}/members`, { data: [] })).status()).toBe(404);
	// Client research: A's company can't be watched or researched by B, nor its news read.
	expect((await b.patch(`/api/memento/companies/${ids.company}`, { data: { newsWatch: 'on' } })).status()).toBe(404);
	expect((await b.post('/api/memento/research/run', { data: { companyId: ids.company } })).status()).toBe(404);
	expect((await b.get(`/api/memento/news?contactId=${ids.contact}`)).status()).toBe(404);
	expect(await (await b.get(`/api/memento/news?companyId=${ids.company}`)).json()).toEqual([]);
	expect((await b.patch('/api/memento/news/000000000000000000000000', { data: { status: 'pinned' } })).status()).toBe(404);
	expect((await b.get('/api/memento/research/runs/000000000000000000000000')).status()).toBe(404);
	// Reports: B can't read, re-read, dismiss, delete or download A's, nor add or search one for A's company.
	expect((await b.get(`/api/memento/reports/${ids.report}`)).status()).toBe(404);
	expect((await b.get(`/api/memento/reports/${ids.report}/pdf`)).status()).toBe(404);
	expect((await b.patch(`/api/memento/reports/${ids.report}`, { data: { action: 'read' } })).status()).toBe(404);
	expect((await b.patch(`/api/memento/reports/${ids.report}`, { data: { action: 'dismiss' } })).status()).toBe(404);
	expect((await b.delete(`/api/memento/reports/${ids.report}`)).status()).toBe(404);
	expect((await b.post('/api/memento/reports', { data: { companyId: ids.company, url: 'https://example.com/r.pdf' } })).status()).toBe(404);
	expect((await b.post('/api/memento/reports/find', { data: { companyId: ids.company } })).status()).toBe(404);
	expect(await (await b.get(`/api/memento/reports?companyId=${ids.company}`)).json()).toEqual([]);
});

test("another user's ids can't be used as references", async () => {
	// Event naming A's contact
	expect((await b.post('/api/memento/events', { data: { title: 'x', contactIds: [ids.contact] } })).status()).toBe(400);
	// Job at A's company
	expect(
		(await b.post('/api/memento/contacts', { data: { name: { given: 'x' }, employment: [{ companyId: ids.company }] } })).status()
	).toBe(400);
	// Membership in A's project
	expect(
		(await b.post('/api/memento/contacts', { data: { name: { given: 'x' }, projects: [{ projectId: ids.project }] } })).status()
	).toBe(400);
	// A's contact as a member of B's own project
	const own = await b.post('/api/memento/projects', { data: { name: `B project ${stamp}` } });
	const ownId = (await own.json())._id;
	expect((await b.put(`/api/memento/projects/${ownId}/members`, { data: [{ contactId: ids.contact }] })).status()).toBe(400);
	await b.delete(`/api/memento/projects/${ownId}`);
	// A's contact as B's contact's manager or dotted line
	expect(
		(await b.post('/api/memento/contacts', { data: { name: { given: 'x' }, employment: [{ companyName: `B co ${stamp}`, reportsTo: ids.contact }] } })).status()
	).toBe(400);
	expect(
		(await b.post('/api/memento/contacts', { data: { name: { given: 'x' }, employment: [{ companyName: `B co ${stamp}`, dottedTo: [ids.contact] }] } })).status()
	).toBe(400);
	// Setting a line at A's company
	expect((await b.patch(`/api/memento/companies/${ids.company}/org`, { data: { contactId: ids.contact } })).status()).toBe(404);
	// A follow-up about A's contact
	expect((await b.post('/api/memento/followups', { data: { title: 'x', contactIds: [ids.contact] } })).status()).toBe(400);
	// Quick add with a LinkedIn profile A has must not reveal A's contact:
	// B gets the empty form, not a redirect.
	const li = `https://www.linkedin.com/in/iso-${stamp}`;
	const aLi = await a.post('/api/memento/contacts', { data: { name: { given: 'IsoLi' }, linkedinUrl: li } });
	expect(aLi.status()).toBe(201);
	const quick = await b.get(`/memento/new?linkedin=${encodeURIComponent(li)}`, { maxRedirects: 0 });
	expect(quick.status()).toBe(200);
	await a.delete(`/api/memento/contacts/${(await aLi.json())._id}`);
	// A's contact as B's contact's connection
	expect((await b.post('/api/memento/contacts', { data: { name: { given: 'x' }, links: [{ contactId: ids.contact, kind: 'partner' }] } })).status()).toBe(400);
	// Project for A's client company
	expect((await b.post('/api/memento/projects', { data: { name: 'x', clientId: ids.company } })).status()).toBe(400);
	// A's contact as introducer
	expect((await b.post('/api/memento/contacts', { data: { name: { given: 'x' }, met: { introducedBy: ids.contact } } })).status()).toBe(400);
});

test('settings are per user', async () => {
	const mine = await (await a.get('/api/memento/settings')).json();
	expect((await b.put('/api/memento/settings', { data: { nudgesEnabled: false, intervals: { 5: 7 } } })).status()).toBe(200);
	expect(await (await a.get('/api/memento/settings')).json()).toEqual(mine);
	await b.put('/api/memento/settings', { data: { nudgesEnabled: true } });
});

test("A's data survived B's attempts", async () => {
	const c = await (await a.get(`/api/memento/contacts/${ids.contact}`)).json();
	expect(c.name.given).toBe(`Iso${stamp}`);
	expect(c.photos[0].isPrimary).toBe(true);
	expect(c.projects[0].projectId).toBe(ids.project);
	const p = await (await a.get(`/api/memento/projects/${ids.project}`)).json();
	expect(p.name).toBe(`IsoProject ${stamp}`);
	const r = await a.get(`/api/memento/reports/${ids.report}`);
	expect(r.status()).toBe(200);
	expect((await a.get(`/api/memento/reports/${ids.report}/pdf`)).status()).toBe(200);
});
