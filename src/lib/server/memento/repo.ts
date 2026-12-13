/**
 * Memento data access — the ONLY module that touches the Memento models.
 *
 * Isolation rule: every function takes the session user's nickname and injects
 * `{ createdBy: user }` into every filter, update and lookup. Route handlers
 * never call the models directly. Cross-references a client submits (company
 * ids, contact ids, attribute ids, introducer) are checked to belong to the same
 * user before they are written; foreign or unknown ids answer 404 (never 403),
 * so a user can't even learn that another user's record exists.
 */
import mongoose from 'mongoose';
import { error } from '@sveltejs/kit';
import { dbConnect } from '#utils/db.ts';
import { MementoContact } from '#models/MementoContact.ts';
import { MementoCompany } from '#models/MementoCompany.ts';
import { MementoEvent } from '#models/MementoEvent.ts';
import { MementoAttributeDef } from '#models/MementoAttributeDef.ts';
import { MementoProject } from '#models/MementoProject.ts';
import { MementoSettings } from '#models/MementoSettings.ts';
import { MementoFollowUp } from '#models/MementoFollowUp.ts';
import { MementoNewsItem } from '#models/MementoNewsItem.ts';
import { MementoResearchRun } from '#models/MementoResearchRun.ts';
import { MementoReport } from '#models/MementoReport.ts';
import { deleteReportPdf } from '#lib/server/memento/reportFiles.ts';
import { isIsoDay, normalizeFuzzy, todayIso, type FuzzyDate } from '#lib/memento/fuzzyDate.ts';
import {
	AGE_RANGES,
	ATTRIBUTE_KINDS,
	BUILDS,
	CHANNEL_KINDS,
	DATE_KINDS,
	EVENT_TYPES,
	GLASSES,
	HEIGHTS,
	LEVELS,
	LINK_KINDS,
	INTERVAL_BY_CLOSENESS,
	defaultSettings,
	PROJECT_SIDES,
	PROJECT_STATUSES,
	RELATIONSHIP_TYPES,
	STATUSES,
	normalizeTag,
	type AttributeDefDTO,
	COMPANY_MEDIA,
	type CompanyDTO,
	type CompanyMediaSlot,
	type ContactDTO,
	type EventDTO,
	type MementoIndex,
	type MementoSettingsDTO,
	type FollowUpDTO,
	type NewsItemDTO,
	type ResearchRunDTO,
	type ReportDTO,
	NEWS_WATCH,
	type ProjectDTO
} from '#lib/memento/types.ts';
import { cropPhoto, deletePhotoFiles } from './photos';
import { currentJobsAt, orgAround } from '#lib/memento/org.ts';
import { contactName as nameOfContact, primaryPhoto as photoOf } from '#lib/memento/types.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Lean = Record<string, any>;

const MAX_PHOTOS = 30;
const MAX_LIST = 50;

// ---------------------------------------------------------------- sanitizers

const str = (v: unknown, max = 500): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strArr = (v: unknown, max = 80, items = MAX_LIST): string[] => {
	if (!Array.isArray(v)) return [];
	const out: string[] = [];
	for (const x of v) {
		const s = str(x, max);
		if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
		if (out.length >= items) break;
	}
	return out;
};
const tagArr = (v: unknown): string[] => [...new Set(strArr(v, 60).map(normalizeTag).filter(Boolean))];
function oneOf<T extends string>(v: unknown, list: readonly T[]): T | '' {
	return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : '';
}
const isOid = (v: unknown): v is string => typeof v === 'string' && mongoose.Types.ObjectId.isValid(v) && /^[0-9a-f]{24}$/i.test(v);
const intIn = (v: unknown, lo: number, hi: number): number | null => {
	const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
	return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** Normalise a LinkedIn profile URL to `https://www.linkedin.com/in/<slug>`; '' if not one. */
export function normalizeLinkedinUrl(v: unknown): string {
	const s = str(v, 300);
	if (!s) return '';
	const m = /linkedin\.com\/in\/([^/?#\s]+)/i.exec(s);
	return m ? `https://www.linkedin.com/in/${decodeURIComponent(m[1]).toLowerCase()}` : '';
}

function assertOid(id: string, label: string): void {
	if (!isOid(id)) throw error(404, `${label} not found`);
}

// ---------------------------------------------------------------- mappers

const fd = (v: any): FuzzyDate | null => (v && v.start ? { precision: v.precision, start: v.start, end: v.end } : null);
const iso = (d: any): string => (d instanceof Date ? d.toISOString() : String(d ?? ''));

function toContact(d: Lean): ContactDTO {
	return {
		_id: String(d._id),
		name: { given: d.name?.given ?? '', family: d.name?.family ?? '', display: d.name?.display ?? '' },
		aliases: d.aliases ?? [],
		pronunciation: d.pronunciation ?? '',
		photos: (d.photos ?? []).map((p: Lean) => ({ file: p.file, caption: p.caption ?? '', isPrimary: !!p.isPrimary })),
		employment: (d.employment ?? []).map((e: Lean) => ({
			companyId: String(e.companyId),
			role: e.role ?? '',
			from: fd(e.from),
			to: fd(e.to),
			ended: !!e.ended,
			reportsTo: e.reportsTo ? String(e.reportsTo) : null,
			dottedTo: (e.dottedTo ?? []).map(String),
			level: e.level ?? ''
		})),
		projects: (d.projects ?? []).map((p: Lean) => ({
			projectId: String(p.projectId),
			role: p.role ?? '',
			side: p.side || 'firm'
		})),
		links: (d.links ?? []).map((l: Lean) => ({ contactId: String(l.contactId), kind: l.kind || 'other', note: l.note ?? '' })),
		channels: (d.channels ?? []).map((c: Lean) => ({ kind: c.kind, value: c.value ?? '', label: c.label ?? '' })),
		linkedinUrl: d.linkedinUrl ?? '',
		met: {
			date: fd(d.met?.date),
			place: d.met?.place ?? '',
			occasion: d.met?.occasion ?? '',
			introducedBy: d.met?.introducedBy ? String(d.met.introducedBy) : null
		},
		relationshipType: d.relationshipType ?? '',
		closeness: d.closeness ?? null,
		status: d.status ?? '',
		location: { city: d.location?.city ?? '', country: d.location?.country ?? '' },
		nationality: d.nationality ?? [],
		languages: d.languages ?? [],
		appearance: {
			ageRange: d.appearance?.ageRange ?? '',
			height: d.appearance?.height ?? '',
			build: d.appearance?.build ?? '',
			hair: d.appearance?.hair ?? '',
			eyes: d.appearance?.eyes ?? '',
			glasses: d.appearance?.glasses ?? '',
			facialHair: d.appearance?.facialHair ?? '',
			recogniseBy: d.appearance?.recogniseBy ?? ''
		},
		custom: (d.custom ?? []).map((c: Lean) => ({ defId: String(c.defId), value: c.value })),
		tags: d.tags ?? [],
		notes: d.notes ?? '',
		dates: (d.dates ?? []).map((x: Lean) => ({
			kind: x.kind,
			label: x.label ?? '',
			month: x.month,
			day: x.day,
			year: x.year ?? null
		})),
		nudge: { enabled: d.nudge?.enabled !== false, intervalDays: d.nudge?.intervalDays ?? null, snoozedUntil: d.nudge?.snoozedUntil ?? null },
		lastContactAt: d.lastContactAt ?? null,
		archived: !!d.archived,
		stub: !!d.stub,
		createdAt: iso(d.createdAt),
		updatedAt: iso(d.updatedAt)
	};
}

function toCompany(d: Lean): CompanyDTO {
	return {
		_id: String(d._id),
		name: d.name,
		aliases: d.aliases ?? [],
		website: d.website ?? '',
		industry: d.industry ?? '',
		location: d.location ?? '',
		notes: d.notes ?? '',
		tags: d.tags ?? [],
		image: d.image ?? '',
		icon: d.icon ?? '',
		iconDark: d.iconDark ?? '',
		newsWatch: d.newsWatch ?? 'auto'
	};
}

function toNews(d: Lean): NewsItemDTO {
	return {
		_id: String(d._id),
		companyId: String(d.companyId),
		url: d.url,
		title: d.title,
		source: d.source ?? '',
		publishedAt: d.publishedAt ?? null,
		summary: d.summary ?? '',
		category: d.category ?? 'other',
		relevance: d.relevance ?? 0,
		mentionedContactIds: (d.mentionedContactIds ?? []).map(String),
		talkingPoints: (d.talkingPoints ?? []).map((p: Lean) => ({ contactId: String(p.contactId), text: p.text ?? '' })),
		status: d.status ?? 'new',
		createdAt: iso(d.createdAt)
	};
}

export function toReport(d: Lean): ReportDTO {
	return {
		_id: String(d._id),
		companyId: String(d.companyId),
		kind: d.kind ?? 'annual',
		year: d.year,
		title: d.title ?? '',
		url: d.url ?? '',
		hasFile: !!d.file,
		status: d.status ?? 'queued',
		pages: d.pages ?? 0,
		progress: { done: d.progress?.done ?? 0, total: d.progress?.total ?? 0 },
		summary: d.summary ?? '',
		facts: (d.facts ?? []).map((f: Lean) => ({
			kind: f.kind,
			text: f.text ?? '',
			label: f.label ?? '',
			value: f.value ?? '',
			change: f.change ?? '',
			name: f.name ?? '',
			role: f.role ?? '',
			contactId: f.contactId ? String(f.contactId) : null,
			page: f.page ?? 0
		})),
		talkingPoints: (d.talkingPoints ?? []).map((p: Lean) => ({ contactId: String(p.contactId), text: p.text ?? '' })),
		problems: d.problems ?? [],
		readAt: d.readAt ? iso(d.readAt) : null,
		createdAt: iso(d.createdAt)
	};
}

function toRun(d: Lean): ResearchRunDTO {
	return {
		_id: String(d._id),
		trigger: d.trigger,
		status: d.status,
		startedAt: iso(d.startedAt),
		finishedAt: d.finishedAt ? iso(d.finishedAt) : null,
		companyIds: (d.companyIds ?? []).map(String),
		found: d.found ?? 0,
		read: d.read ?? 0,
		kept: d.kept ?? 0,
		problems: d.problems ?? []
	};
}

function toEvent(d: Lean): EventDTO {
	return {
		_id: String(d._id),
		title: d.title,
		type: d.type,
		description: d.description ?? '',
		date: fd(d.date),
		location: d.location ?? '',
		companyId: d.companyId ? String(d.companyId) : null,
		projectId: d.projectId ? String(d.projectId) : null,
		contactIds: (d.contactIds ?? []).map(String),
		tags: d.tags ?? [],
		photos: (d.photos ?? []).map((p: Lean) => ({ file: p.file, caption: p.caption ?? '' }))
	};
}

function toProject(d: Lean): ProjectDTO {
	return {
		_id: String(d._id),
		name: d.name,
		aliases: d.aliases ?? [],
		clientId: d.clientId ? String(d.clientId) : null,
		topics: d.topics ?? [],
		period: fd(d.period),
		status: d.status ?? '',
		location: d.location ?? '',
		notes: d.notes ?? '',
		me: { involved: !!d.me?.involved, role: d.me?.role ?? '' }
	};
}

function toFollowUp(d: Lean): FollowUpDTO {
	return {
		_id: String(d._id),
		title: d.title,
		contactIds: (d.contactIds ?? []).map(String),
		eventId: d.eventId ? String(d.eventId) : null,
		due: d.due ?? null,
		done: !!d.done,
		doneAt: d.doneAt ?? null,
		note: d.note ?? '',
		createdAt: iso(d.createdAt)
	};
}

function toAttribute(d: Lean): AttributeDefDTO {
	return { _id: String(d._id), label: d.label, kind: d.kind, options: d.options ?? [] };
}

// ---------------------------------------------------------------- ownership

/** Ids from `ids` that are NOT `user`'s records in `model`. */
async function foreignIds(model: mongoose.Model<any>, user: string, ids: string[]): Promise<string[]> {
	const unique = [...new Set(ids)];
	if (!unique.length) return [];
	if (unique.some((id) => !isOid(id))) return unique.filter((id) => !isOid(id));
	const found = await model.find({ createdBy: user, _id: { $in: unique } }, { _id: 1 }).lean();
	const have = new Set(found.map((f: Lean) => String(f._id)));
	return unique.filter((id) => !have.has(id));
}

async function requireOwned(model: mongoose.Model<any>, user: string, ids: string[], label: string): Promise<void> {
	if ((await foreignIds(model, user, ids)).length) throw error(400, `Unknown ${label}`);
}

// ---------------------------------------------------------------- companies

/** Find one of `user`'s companies by name or alias (case-insensitive), or create it. */
async function resolveCompanyByName(user: string, name: string, cache: Lean[]): Promise<string> {
	const lower = name.toLowerCase();
	const hit = cache.find(
		(c) => c.name.toLowerCase() === lower || (c.aliases ?? []).some((a: string) => a.toLowerCase() === lower)
	);
	if (hit) return String(hit._id);
	const created = await MementoCompany.create({ createdBy: user, name });
	cache.push(created.toObject());
	return String(created._id);
}

function sanitizeCompany(raw: Lean) {
	const name = str(raw.name, 200);
	if (!name) throw error(400, 'Company name required');
	return {
		name,
		aliases: strArr(raw.aliases, 200),
		website: str(raw.website, 300),
		industry: str(raw.industry, 120),
		location: str(raw.location, 200),
		notes: str(raw.notes, 20000),
		tags: tagArr(raw.tags),
		// Only when given: the edit form doesn't carry it, and must not reset it.
		...(raw.newsWatch !== undefined ? { newsWatch: oneOf(raw.newsWatch, NEWS_WATCH) || 'auto' } : {})
	};
}

export async function listCompanies(user: string): Promise<CompanyDTO[]> {
	await dbConnect();
	const docs = await MementoCompany.find({ createdBy: user }).sort({ name: 1 }).lean();
	return docs.map(toCompany);
}

export async function getCompany(user: string, id: string): Promise<CompanyDTO> {
	assertOid(id, 'Company');
	await dbConnect();
	const doc = await MementoCompany.findOne({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Company not found');
	return toCompany(doc);
}

/** Company page: the company, its current/former people and related events. */
export async function getCompanyPage(user: string, id: string) {
	const company = await getCompany(user, id);
	const [people, companyEvents] = await Promise.all([
		MementoContact.find({ createdBy: user, 'employment.companyId': id }).lean(),
		MementoEvent.find({ createdBy: user, companyId: id }).lean()
	]);
	const contacts = people.map(toContact);
	const personIds = contacts.map((c) => c._id);
	const peopleEvents = personIds.length
		? await MementoEvent.find({ createdBy: user, contactIds: { $in: personIds } }).lean()
		: [];
	const seen = new Set<string>();
	const events = [...companyEvents, ...peopleEvents]
		.map(toEvent)
		.filter((e) => (seen.has(e._id) ? false : (seen.add(e._id), true)));
	const current = contacts.filter((c) => c.employment.some((e) => e.companyId === id && !e.ended));
	const former = contacts.filter((c) => !current.includes(c));
	const projects = (await MementoProject.find({ createdBy: user, clientId: id }).lean()).map(toProject);
	const [news, lastRun, reports] = await Promise.all([
		listNews(user, { companyId: id }),
		MementoResearchRun.findOne({ createdBy: user, companyIds: id }).sort({ startedAt: -1 }).lean(),
		listReports(user, { companyId: id })
	]);
	return { company, current, former, events, projects, contactNames: await contactLites(user), news, lastRun: lastRun ? toRun(lastRun) : null, reports };
}

export async function createCompany(user: string, raw: Lean): Promise<CompanyDTO> {
	await dbConnect();
	const doc = await MementoCompany.create({ createdBy: user, ...sanitizeCompany(raw) });
	return toCompany(doc.toObject());
}

export async function updateCompany(user: string, id: string, raw: Lean): Promise<CompanyDTO> {
	assertOid(id, 'Company');
	await dbConnect();
	const doc = await MementoCompany.findOneAndUpdate({ _id: id, createdBy: user }, { $set: sanitizeCompany(raw) }, { new: true }).lean();
	if (!doc) throw error(404, 'Company not found');
	return toCompany(doc);
}

/** Just the "watch news" setting. */
export async function setCompanyNewsWatch(user: string, id: string, value: unknown): Promise<CompanyDTO> {
	assertOid(id, 'Company');
	const v = oneOf(value, NEWS_WATCH);
	if (!v) throw error(400, 'Bad newsWatch');
	await dbConnect();
	const doc = await MementoCompany.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { newsWatch: v } }, { new: true }).lean();
	if (!doc) throw error(404, 'Company not found');
	return toCompany(doc);
}

/** Delete a company; employment entries pointing at it go, events lose the link. */
export async function deleteCompany(user: string, id: string): Promise<void> {
	assertOid(id, 'Company');
	await dbConnect();
	const doc = await MementoCompany.findOneAndDelete({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Company not found');
	await deletePhotoFiles(user, COMPANY_MEDIA.map((k) => doc[k]).filter(Boolean));
	await MementoNewsItem.deleteMany({ createdBy: user, companyId: id });
	for (const r of await MementoReport.find({ createdBy: user, companyId: id, file: { $ne: '' } }, { file: 1 }).lean()) await deleteReportPdf(user, r.file);
	await MementoReport.deleteMany({ createdBy: user, companyId: id });
	await MementoContact.updateMany({ createdBy: user }, { $pull: { employment: { companyId: id } } });
	await MementoEvent.updateMany({ createdBy: user, companyId: id }, { $set: { companyId: null } });
	await MementoProject.updateMany({ createdBy: user, clientId: id }, { $set: { clientId: null } });
}

/** Put a picture into one of a company's slots; the file it replaces is deleted. */
export async function setCompanyMedia(user: string, id: string, slot: CompanyMediaSlot, file: string): Promise<CompanyDTO> {
	assertOid(id, 'Company');
	await dbConnect();
	const before = await MementoCompany.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { [slot]: file } }).lean();
	if (!before) throw error(404, 'Company not found');
	if (before[slot] && before[slot] !== file) await deletePhotoFiles(user, [before[slot]]);
	return getCompany(user, id);
}

export async function clearCompanyMedia(user: string, id: string, slot: CompanyMediaSlot): Promise<CompanyDTO> {
	assertOid(id, 'Company');
	await dbConnect();
	const before = await MementoCompany.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { [slot]: '' } }).lean();
	if (!before) throw error(404, 'Company not found');
	if (before[slot]) await deletePhotoFiles(user, [before[slot]]);
	return getCompany(user, id);
}

// ---------------------------------------------------------------- projects

/** Find one of `user`'s projects by name or alias (case-insensitive), or create it. */
async function resolveProjectByName(user: string, name: string, cache: Lean[]): Promise<string> {
	const lower = name.toLowerCase();
	const hit = cache.find(
		(p) => p.name.toLowerCase() === lower || (p.aliases ?? []).some((a: string) => a.toLowerCase() === lower)
	);
	if (hit) return String(hit._id);
	const created = await MementoProject.create({ createdBy: user, name, status: 'active' });
	cache.push(created.toObject());
	return String(created._id);
}

/** Validate a project body. The client company is resolved last (it may be created). */
async function sanitizeProject(user: string, raw: Lean) {
	const name = str(raw.name, 200);
	if (!name) throw error(400, 'Project name required');
	let clientId: string | null = null;
	if (raw.clientId) {
		if (!isOid(raw.clientId)) throw error(400, 'Unknown company');
		await requireOwned(MementoCompany, user, [raw.clientId], 'company');
		clientId = raw.clientId;
	}
	const base = {
		name,
		aliases: strArr(raw.aliases, 200),
		topics: tagArr(raw.topics),
		period: normalizeFuzzy(raw.period),
		status: oneOf(raw.status, PROJECT_STATUSES),
		location: str(raw.location, 200),
		notes: str(raw.notes, 20000),
		me: { involved: !!raw.me?.involved, role: str(raw.me?.role, 200) }
	};
	const clientName = str(raw.clientName, 200);
	if (!clientId && clientName) {
		clientId = await resolveCompanyByName(user, clientName, await MementoCompany.find({ createdBy: user }).lean());
	}
	return { ...base, clientId };
}

export async function listProjects(user: string): Promise<ProjectDTO[]> {
	await dbConnect();
	return (await MementoProject.find({ createdBy: user }).sort({ name: 1 }).lean()).map(toProject);
}

export async function getProject(user: string, id: string): Promise<ProjectDTO> {
	assertOid(id, 'Project');
	await dbConnect();
	const doc = await MementoProject.findOne({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Project not found');
	return toProject(doc);
}

/** Project page: the project, its client, the people on it and its events. */
export async function getProjectPage(user: string, id: string) {
	const project = await getProject(user, id);
	const [people, events, companies, contactNames, eventTags] = await Promise.all([
		MementoContact.find({ createdBy: user, 'projects.projectId': id }).lean(),
		MementoEvent.find({ createdBy: user, projectId: id }).lean(),
		listCompanies(user),
		contactLites(user),
		listEventTags(user)
	]);
	return { project, members: people.map(toContact), events: events.map(toEvent), companies, contactNames, ...eventTags };
}

export async function createProject(user: string, raw: Lean): Promise<ProjectDTO> {
	await dbConnect();
	const doc = await MementoProject.create({ createdBy: user, ...(await sanitizeProject(user, raw)) });
	return toProject(doc.toObject());
}

export async function updateProject(user: string, id: string, raw: Lean): Promise<ProjectDTO> {
	assertOid(id, 'Project');
	await dbConnect();
	if (!(await MementoProject.exists({ _id: id, createdBy: user }))) throw error(404, 'Project not found');
	const data = await sanitizeProject(user, raw);
	const doc = await MementoProject.findOneAndUpdate({ _id: id, createdBy: user }, { $set: data }, { new: true }).lean();
	if (!doc) throw error(404, 'Project not found');
	return toProject(doc);
}

/**
 * Replace a project's member list from the project side. Membership is stored
 * on each contact (`projects[]`), so this pulls the project from everyone and
 * pushes it back onto the listed contacts — all of which must be mine.
 */
export async function setProjectMembers(user: string, id: string, raw: unknown): Promise<{ contactId: string; role: string; side: string }[]> {
	assertOid(id, 'Project');
	await dbConnect();
	if (!(await MementoProject.exists({ _id: id, createdBy: user }))) throw error(404, 'Project not found');
	const seen = new Set<string>();
	const members: { contactId: string; role: string; side: string }[] = [];
	for (const m of (Array.isArray(raw) ? raw : []).slice(0, 500)) {
		const contactId = String(m?.contactId ?? '');
		if (!isOid(contactId)) throw error(400, 'Unknown contact');
		if (seen.has(contactId)) continue;
		seen.add(contactId);
		members.push({ contactId, role: str(m?.role, 200), side: oneOf(m?.side, PROJECT_SIDES) || 'firm' });
	}
	await requireOwned(MementoContact, user, members.map((x) => x.contactId), 'contact');
	await MementoContact.updateMany({ createdBy: user, 'projects.projectId': id }, { $pull: { projects: { projectId: id } } });
	if (members.length) {
		await MementoContact.bulkWrite(
			members.map((x) => ({
				updateOne: {
					filter: { _id: x.contactId, createdBy: user },
					update: { $push: { projects: { projectId: id, role: x.role, side: x.side } } }
				}
			}))
		);
	}
	return members;
}

/** Delete a project; people lose the membership, events lose the link. */
export async function deleteProject(user: string, id: string): Promise<void> {
	assertOid(id, 'Project');
	await dbConnect();
	const res = await MementoProject.deleteOne({ _id: id, createdBy: user });
	if (!res.deletedCount) throw error(404, 'Project not found');
	await MementoContact.updateMany({ createdBy: user }, { $pull: { projects: { projectId: id } } });
	await MementoEvent.updateMany({ createdBy: user, projectId: id }, { $set: { projectId: null } });
}

// ---------------------------------------------------------------- attributes

function sanitizeAttribute(raw: Lean) {
	const label = str(raw.label, 80);
	if (!label) throw error(400, 'Label required');
	const kind = oneOf(raw.kind, ATTRIBUTE_KINDS) || 'text';
	return { label, kind, options: kind === 'text' ? [] : strArr(raw.options, 80, 100) };
}

export async function listAttributes(user: string): Promise<AttributeDefDTO[]> {
	await dbConnect();
	return (await MementoAttributeDef.find({ createdBy: user }).sort({ label: 1 }).lean()).map(toAttribute);
}

export async function createAttribute(user: string, raw: Lean): Promise<AttributeDefDTO> {
	await dbConnect();
	const doc = await MementoAttributeDef.create({ createdBy: user, ...sanitizeAttribute(raw) });
	return toAttribute(doc.toObject());
}

export async function updateAttribute(user: string, id: string, raw: Lean): Promise<AttributeDefDTO> {
	assertOid(id, 'Attribute');
	await dbConnect();
	const doc = await MementoAttributeDef.findOneAndUpdate(
		{ _id: id, createdBy: user },
		{ $set: sanitizeAttribute(raw) },
		{ new: true }
	).lean();
	if (!doc) throw error(404, 'Attribute not found');
	return toAttribute(doc);
}

export async function deleteAttribute(user: string, id: string): Promise<void> {
	assertOid(id, 'Attribute');
	await dbConnect();
	const res = await MementoAttributeDef.deleteOne({ _id: id, createdBy: user });
	if (!res.deletedCount) throw error(404, 'Attribute not found');
	await MementoContact.updateMany({ createdBy: user }, { $pull: { custom: { defId: id } } });
}

// ---------------------------------------------------------------- contacts

/**
 * Turn an untrusted contact body into a document. Resolves companies (by id —
 * which must be the user's — or by name, matched or created) and checks every
 * other reference belongs to `user`.
 */
async function sanitizeContact(user: string, raw: Lean, selfId?: string) {
	const given = str(raw.name?.given, 120);
	const family = str(raw.name?.family, 120);
	const display = str(raw.name?.display, 200);
	if (!given && !family && !display) throw error(400, 'Name required');

	// Introducer must be another of my contacts.
	let introducedBy: string | null = null;
	if (raw.met?.introducedBy) {
		if (!isOid(raw.met.introducedBy) || raw.met.introducedBy === selfId) throw error(400, 'Unknown introducer');
		await requireOwned(MementoContact, user, [raw.met.introducedBy], 'introducer');
		introducedBy = raw.met.introducedBy;
	}

	// Custom attributes must reference my definitions; values shaped by kind.
	const defs = await MementoAttributeDef.find({ createdBy: user }).lean();
	const defById = new Map(defs.map((d) => [String(d._id), d]));
	const custom = [];
	for (const c of Array.isArray(raw.custom) ? raw.custom : []) {
		const def = defById.get(String(c?.defId));
		if (!def) throw error(400, 'Unknown attribute');
		if (def.kind === 'multiselect') {
			const vals = strArr(c.value, 80).filter((v) => def.options.includes(v));
			if (vals.length) custom.push({ defId: String(def._id), value: vals });
		} else {
			const v = str(c.value, 500);
			if (v && (def.kind === 'text' || def.options.includes(v))) custom.push({ defId: String(def._id), value: v });
		}
	}

	// Project memberships → project ids (by id, or by name: matched or created).
	const projects: Lean[] = await MementoProject.find({ createdBy: user }).lean();
	const ownedProjectIds = new Set(projects.map((p) => String(p._id)));
	const projectRows: { projectId: string; role: string; side: string; name: string }[] = [];
	for (const p of (Array.isArray(raw.projects) ? raw.projects : []).slice(0, MAX_LIST)) {
		if (isOid(p?.projectId)) {
			if (!ownedProjectIds.has(p.projectId)) throw error(400, 'Unknown project');
			projectRows.push({ projectId: p.projectId, role: str(p.role, 200), side: oneOf(p.side, PROJECT_SIDES) || 'firm', name: '' });
		} else {
			const name = str(p?.projectName, 200);
			if (name) projectRows.push({ projectId: '', role: str(p.role, 200), side: oneOf(p.side, PROJECT_SIDES) || 'firm', name });
		}
	}

	// Reporting lines: every manager / dotted line must be one of my contacts,
	// never the person themself, and the solid lines must not loop.
	const rawJobs = (Array.isArray(raw.employment) ? raw.employment : []).slice(0, MAX_LIST);
	const lineRefs = new Set<string>();
	const solid = new Set<string>();
	for (const e of rawJobs) {
		if (e?.reportsTo) {
			if (!isOid(e.reportsTo) || e.reportsTo === selfId) throw error(400, 'Unknown manager');
			lineRefs.add(e.reportsTo);
			if (!e.ended && !e.to) solid.add(e.reportsTo);
		}
		for (const d of Array.isArray(e?.dottedTo) ? e.dottedTo.slice(0, MAX_LIST) : []) {
			if (!isOid(d) || d === selfId) throw error(400, 'Unknown manager');
			lineRefs.add(d);
		}
	}
	await requireOwned(MementoContact, user, [...lineRefs], 'manager');
	if (selfId) await assertNoCycle(user, selfId, [...solid]);

	// Connections to other people: mine, never self, one per person.
	const links: { contactId: string; kind: string; note: string }[] = [];
	for (const l of (Array.isArray(raw.links) ? raw.links : []).slice(0, MAX_LIST)) {
		const contactId = String(l?.contactId ?? '');
		if (!isOid(contactId) || contactId === selfId) throw error(400, 'Unknown contact');
		if (links.some((x) => x.contactId === contactId)) continue;
		links.push({ contactId, kind: oneOf(l?.kind, LINK_KINDS) || 'other', note: str(l?.note, 200) });
	}
	await requireOwned(MementoContact, user, links.map((l) => l.contactId), 'contact');

	// Employment → company ids. Resolved last: it may create companies, which
	// must not happen for a body that fails any other check.
	const companies: Lean[] = await MementoCompany.find({ createdBy: user }).lean();
	const ownedCompanyIds = new Set(companies.map((c) => String(c._id)));
	const employment = [];
	for (const e of rawJobs) {
		let companyId = '';
		if (isOid(e?.companyId)) {
			if (!ownedCompanyIds.has(e.companyId)) throw error(400, 'Unknown company');
			companyId = e.companyId;
		} else {
			const name = str(e?.companyName, 200);
			if (!name) continue;
			companyId = await resolveCompanyByName(user, name, companies);
			ownedCompanyIds.add(companyId);
		}
		// A manager typed by name becomes a placeholder at the same company.
		let reportsTo: string | null = e.reportsTo ?? null;
		const managerName = str(e.reportsToName, 200);
		if (!reportsTo && managerName) reportsTo = await createStub(user, managerName, companyId);
		employment.push({
			companyId,
			role: str(e.role, 200),
			from: normalizeFuzzy(e.from),
			to: normalizeFuzzy(e.to),
			ended: !!e.ended || !!normalizeFuzzy(e.to),
			reportsTo,
			dottedTo: [...new Set((Array.isArray(e.dottedTo) ? e.dottedTo : []).slice(0, MAX_LIST).map(String))],
			level: oneOf(e.level, LEVELS)
		});
	}

	const channels = (Array.isArray(raw.channels) ? raw.channels : [])
		.slice(0, MAX_LIST)
		.map((c: Lean) => ({ kind: oneOf(c?.kind, CHANNEL_KINDS), value: str(c?.value, 500), label: str(c?.label, 60) }))
		.filter((c: Lean) => c.kind && c.value);

	const dates = (Array.isArray(raw.dates) ? raw.dates : [])
		.slice(0, MAX_LIST)
		.map((d: Lean) => ({
			kind: oneOf(d?.kind, DATE_KINDS),
			label: str(d?.label, 120),
			month: intIn(d?.month, 1, 12),
			day: intIn(d?.day, 1, 31),
			year: intIn(d?.year, 1900, 2200)
		}))
		.filter((d: Lean) => d.kind && d.month && d.day);

	// Unknown project names are created only now, after every check passed.
	const projectRefs = [];
	const seenProjects = new Set<string>();
	for (const p of projectRows) {
		const projectId = p.projectId || (await resolveProjectByName(user, p.name, projects));
		if (seenProjects.has(projectId)) continue;
		seenProjects.add(projectId);
		projectRefs.push({ projectId, role: p.role, side: p.side });
	}

	const a = raw.appearance ?? {};
	return {
		name: { given, family, display },
		aliases: strArr(raw.aliases, 120),
		pronunciation: str(raw.pronunciation, 200),
		employment,
		projects: projectRefs,
		links,
		channels,
		linkedinUrl: normalizeLinkedinUrl(raw.linkedinUrl),
		met: {
			date: normalizeFuzzy(raw.met?.date),
			place: str(raw.met?.place, 200),
			occasion: str(raw.met?.occasion, 300),
			introducedBy
		},
		relationshipType: oneOf(raw.relationshipType, RELATIONSHIP_TYPES),
		closeness: intIn(raw.closeness, 1, 5),
		status: oneOf(raw.status, STATUSES),
		location: { city: str(raw.location?.city, 120), country: str(raw.location?.country, 120) },
		nationality: strArr(raw.nationality),
		languages: strArr(raw.languages),
		appearance: {
			ageRange: oneOf(a.ageRange, AGE_RANGES),
			height: oneOf(a.height, HEIGHTS),
			build: oneOf(a.build, BUILDS),
			hair: str(a.hair, 120),
			eyes: str(a.eyes, 120),
			glasses: oneOf(a.glasses, GLASSES),
			facialHair: str(a.facialHair, 120),
			recogniseBy: str(a.recogniseBy, 500)
		},
		custom,
		tags: tagArr(raw.tags),
		notes: str(raw.notes, 20000),
		dates,
		'nudge.enabled': raw.nudge?.enabled !== false,
		'nudge.intervalDays': intIn(raw.nudge?.intervalDays, 1, 3650),
		archived: !!raw.archived,
		stub: !!raw.stub
	};
}

function duplicateLinkedin(e: unknown): boolean {
	return !!e && typeof e === 'object' && (e as { code?: number }).code === 11000;
}

/** What identifies my existing contacts (names, emails, LinkedIn) — for import duplicate hints. */
export async function contactKeys(user: string): Promise<{ names: string[]; emails: string[]; linkedin: string[] }> {
	await dbConnect();
	const docs = await MementoContact.find({ createdBy: user }, { name: 1, channels: 1, linkedinUrl: 1 }).lean();
	return {
		names: docs.map((d: Lean) => [d.name?.given, d.name?.family].filter(Boolean).join(' ').toLowerCase()).filter(Boolean),
		emails: docs.flatMap((d: Lean) => (d.channels ?? []).filter((c: Lean) => c.kind === 'email').map((c: Lean) => String(c.value).toLowerCase())),
		linkedin: docs.map((d: Lean) => d.linkedinUrl).filter(Boolean)
	};
}

/** The contact with this (normalised) LinkedIn profile, if any — for quick-add dedupe. */
export async function findContactByLinkedin(user: string, url: string): Promise<string | null> {
	const norm = normalizeLinkedinUrl(url);
	if (!norm) return null;
	await dbConnect();
	const doc = await MementoContact.findOne({ createdBy: user, linkedinUrl: norm }, { _id: 1 }).lean();
	return doc ? String(doc._id) : null;
}

/** Tags in use on the user's contacts, most used first, with counts — for the tag pills. */
export async function listTags(user: string): Promise<{ tags: string[]; tagCounts: Record<string, number> }> {
	await dbConnect();
	const rows: { _id: string; n: number }[] = await MementoContact.aggregate([
		{ $match: { createdBy: user } },
		{ $unwind: '$tags' },
		{ $group: { _id: '$tags', n: { $sum: 1 } } },
		{ $sort: { n: -1, _id: 1 } }
	]);
	const kept = rows.filter((r) => r._id);
	return { tags: kept.map((r) => r._id), tagCounts: Object.fromEntries(kept.map((r) => [r._id, r.n])) };
}

/** Tags in use on the user's events, most used first, with counts — for the event form's pills. */
export async function listEventTags(user: string): Promise<{ eventTags: string[]; eventTagCounts: Record<string, number> }> {
	await dbConnect();
	const rows: { _id: string; n: number }[] = await MementoEvent.aggregate([
		{ $match: { createdBy: user } },
		{ $unwind: '$tags' },
		{ $group: { _id: '$tags', n: { $sum: 1 } } },
		{ $sort: { n: -1, _id: 1 } }
	]);
	const kept = rows.filter((r) => r._id);
	return { eventTags: kept.map((r) => r._id), eventTagCounts: Object.fromEntries(kept.map((r) => [r._id, r.n])) };
}

// ---------------------------------------------------------------- org lines

/** contact id → managers in their current jobs (solid lines). */
async function managerGraph(user: string): Promise<Map<string, string[]>> {
	const docs = await MementoContact.find({ createdBy: user, 'employment.reportsTo': { $ne: null } }, { employment: 1 }).lean();
	const g = new Map<string, string[]>();
	for (const d of docs) {
		const ms = (d.employment ?? []).filter((e: Lean) => !e.ended && e.reportsTo).map((e: Lean) => String(e.reportsTo));
		if (ms.length) g.set(String(d._id), ms);
	}
	return g;
}

/** Refuse a solid line that would make someone (indirectly) their own manager. */
async function assertNoCycle(user: string, selfId: string, managers: string[]): Promise<void> {
	if (!managers.length) return;
	const g = await managerGraph(user);
	g.delete(selfId); // their own lines are being replaced
	const seen = new Set<string>();
	const stack = [...managers];
	while (stack.length) {
		const id = stack.pop()!;
		if (id === selfId) throw error(400, 'Reporting line would loop');
		if (seen.has(id)) continue;
		seen.add(id);
		stack.push(...(g.get(id) ?? []));
	}
}

/** A placeholder for someone I know of but haven't met, working at `companyId`. */
async function createStub(user: string, name: string, companyId: string): Promise<string> {
	const parts = name.trim().split(/\s+/);
	const family = parts.length > 1 ? parts.pop()! : '';
	const doc = await MementoContact.create({
		createdBy: user,
		name: { given: parts.join(' '), family, display: '' },
		employment: [{ companyId, role: '', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }],
		stub: true,
		nudge: { enabled: false, intervalDays: null }
	});
	return String(doc._id);
}

/**
 * Set one person's line in their current job at a company, from the org
 * chart: manager (or a new placeholder by name), dotted lines, level.
 */
export async function setOrgLine(user: string, companyId: string, raw: Lean): Promise<ContactDTO> {
	assertOid(companyId, 'Company');
	await dbConnect();
	await getCompany(user, companyId);
	const contactId = String(raw.contactId ?? '');
	assertOid(contactId, 'Contact');
	const doc = await MementoContact.findOne({ _id: contactId, createdBy: user }).lean();
	if (!doc) throw error(404, 'Contact not found');
	const idx = (doc.employment ?? []).findIndex((e: Lean) => !e.ended && String(e.companyId) === companyId);
	if (idx < 0) throw error(400, 'Not working at this company');
	let reportsTo: string | null = raw.reportsTo ? String(raw.reportsTo) : null;
	const dottedTo = [...new Set((Array.isArray(raw.dottedTo) ? raw.dottedTo : []).slice(0, MAX_LIST).map(String))];
	for (const id of [...(reportsTo ? [reportsTo] : []), ...dottedTo]) {
		if (!isOid(id) || id === contactId) throw error(400, 'Unknown manager');
	}
	await requireOwned(MementoContact, user, [...(reportsTo ? [reportsTo] : []), ...dottedTo], 'manager');
	if (reportsTo) await assertNoCycle(user, contactId, [reportsTo]);
	const managerName = str(raw.reportsToName, 200);
	if (!reportsTo && managerName) reportsTo = await createStub(user, managerName, companyId);
	const set: Lean = {
		[`employment.${idx}.reportsTo`]: reportsTo,
		[`employment.${idx}.dottedTo`]: dottedTo
	};
	if (raw.level !== undefined) set[`employment.${idx}.level`] = oneOf(raw.level, LEVELS);
	const updated = await MementoContact.findOneAndUpdate({ _id: contactId, createdBy: user }, { $set: set }, { new: true }).lean();
	if (!updated) throw error(404, 'Contact not found');
	return toContact(updated);
}

/** Minimal list of the user's contacts for pickers: name, face, last contact. */
export async function contactLites(
	user: string
): Promise<
	{ _id: string; name: string; archived: boolean; photo: string | null; lastContactAt: string | null; worksAt: string[] }[]
> {
	await dbConnect();
	const docs = await MementoContact.find({ createdBy: user }, { name: 1, archived: 1, photos: 1, lastContactAt: 1, employment: 1 }).lean();
	return docs
		.map((d: Lean) => ({
			_id: String(d._id),
			name: d.name?.display || [d.name?.given, d.name?.family].filter(Boolean).join(' '),
			archived: !!d.archived,
			photo: ((d.photos ?? []).find((p: Lean) => p.isPrimary) ?? (d.photos ?? [])[0])?.file ?? null,
			lastContactAt: d.lastContactAt ?? null,
			/** Current employers, to guess a new member's side. */
			worksAt: (d.employment ?? []).filter((e: Lean) => !e.ended).map((e: Lean) => String(e.companyId))
		}))
		.sort((x, y) => x.name.localeCompare(y.name));
}

export async function getContact(user: string, id: string): Promise<ContactDTO> {
	assertOid(id, 'Contact');
	await dbConnect();
	const doc = await MementoContact.findOne({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Contact not found');
	return toContact(doc);
}

/** Everything the contact page shows. */
export async function getContactPage(user: string, id: string) {
	const contact = await getContact(user, id);
	const [events, companies, projects, attributes, contactNames, tagList, eventTags, everyone, settings, followUps] = await Promise.all([
		MementoEvent.find({ createdBy: user, contactIds: id }).lean(),
		listCompanies(user),
		listProjects(user),
		listAttributes(user),
		contactLites(user),
		listTags(user),
		listEventTags(user),
		MementoContact.find({ createdBy: user }).lean(),
		getSettings(user),
		listFollowUps(user, { contactIds: id })
	]);
	const news = await listNews(user, { contactId: id });
	const reports = await listReports(user, { contactId: id });
	// Reporting lines around this person, per current job — as small person cards.
	const all = everyone.map(toContact);
	const card = (c: ContactDTO, companyId?: string) => ({
		_id: c._id,
		name: nameOfContact(c),
		photo: photoOf(c)?.file ?? null,
		role: (companyId ? currentJobsAt(c, companyId)[0] : undefined)?.role ?? currentJobsAt(c)[0]?.role ?? '',
		stub: c.stub
	});
	const org = orgAround(all, id).map((v) => ({
		companyId: v.job.companyId,
		level: v.job.level,
		manager: v.manager ? card(v.manager, v.job.companyId) : null,
		chain: v.chain.map((c) => card(c)),
		peers: v.peers.map((c) => card(c, v.job.companyId)),
		reports: v.reports.map((c) => card(c, v.job.companyId)),
		dotted: v.dotted.map((c) => card(c)),
		dottedFrom: v.dottedFrom.map((c) => card(c, v.job.companyId))
	}));
	// Connections both ways: mine on this contact, and others' that point here.
	const byId = new Map(all.map((c) => [c._id, c]));
	const connections = [
		...contact.links.map((l) => ({ ...l, other: byId.get(l.contactId) })),
		...all.flatMap((c) => c.links.filter((l) => l.contactId === id).map((l) => ({ ...l, contactId: c._id, other: c })))
	]
		.filter((x) => x.other && !x.other.archived)
		.map((x) => ({ kind: x.kind, note: x.note, person: card(x.other!) }))
		.filter((x, i, arr) => arr.findIndex((y) => y.person._id === x.person._id) === i);
	return { contact, events: events.map(toEvent), companies, projects, attributes, contactNames, ...tagList, ...eventTags, org, connections, settings, followUps, news, reports };
}

export async function createContact(user: string, raw: Lean): Promise<ContactDTO> {
	await dbConnect();
	const data = await sanitizeContact(user, raw);
	const { 'nudge.enabled': enabled, 'nudge.intervalDays': intervalDays, ...rest } = data;
	try {
		const doc = await MementoContact.create({ createdBy: user, ...rest, nudge: { enabled, intervalDays } });
		return toContact(doc.toObject());
	} catch (e) {
		if (duplicateLinkedin(e)) throw error(409, 'A contact with this LinkedIn profile already exists');
		throw e;
	}
}

export async function updateContact(user: string, id: string, raw: Lean): Promise<ContactDTO> {
	assertOid(id, 'Contact');
	await dbConnect();
	const exists = await MementoContact.exists({ _id: id, createdBy: user });
	if (!exists) throw error(404, 'Contact not found');
	const data = await sanitizeContact(user, raw, id);
	try {
		const doc = await MementoContact.findOneAndUpdate({ _id: id, createdBy: user }, { $set: data }, { new: true }).lean();
		if (!doc) throw error(404, 'Contact not found');
		return toContact(doc);
	} catch (e) {
		if (duplicateLinkedin(e)) throw error(409, 'A contact with this LinkedIn profile already exists');
		throw e;
	}
}

/** Delete a contact, its photos, its solo events and references to it. */
export async function deleteContact(user: string, id: string): Promise<void> {
	assertOid(id, 'Contact');
	await dbConnect();
	const doc = await MementoContact.findOneAndDelete({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Contact not found');
	await MementoEvent.updateMany({ createdBy: user, contactIds: id }, { $pull: { contactIds: id } });
	await MementoEvent.deleteMany({ createdBy: user, contactIds: { $size: 0 }, companyId: null });
	await MementoContact.updateMany({ createdBy: user, 'met.introducedBy': id }, { $set: { 'met.introducedBy': null } });
	// Reporting lines to them end with them.
	await MementoContact.updateMany(
		{ createdBy: user, 'employment.reportsTo': id },
		{ $set: { 'employment.$[e].reportsTo': null } },
		{ arrayFilters: [{ 'e.reportsTo': new mongoose.Types.ObjectId(id) }] }
	);
	await MementoContact.updateMany({ createdBy: user, 'employment.dottedTo': id }, { $pull: { 'employment.$[].dottedTo': id } });
	await MementoContact.updateMany({ createdBy: user, 'links.contactId': id }, { $pull: { links: { contactId: id } } });
	await MementoFollowUp.updateMany({ createdBy: user, contactIds: id }, { $pull: { contactIds: id } });
	await MementoFollowUp.deleteMany({ createdBy: user, contactIds: { $size: 0 } });
	await deletePhotoFiles(user, (doc.photos ?? []).map((p: Lean) => p.file));
}

// ---------------------------------------------------------------- photos

export async function addPhoto(user: string, id: string, file: string): Promise<ContactDTO> {
	const contact = await getContact(user, id);
	if (contact.photos.length >= MAX_PHOTOS) throw error(400, 'Too many photos');
	const isPrimary = !contact.photos.some((p) => p.isPrimary);
	const doc = await MementoContact.findOneAndUpdate(
		{ _id: id, createdBy: user },
		{ $push: { photos: { file, caption: '', isPrimary } } },
		{ new: true }
	).lean();
	if (!doc) throw error(404, 'Contact not found');
	return toContact(doc);
}

export async function updatePhoto(
	user: string,
	id: string,
	file: string,
	patch: { isPrimary?: unknown; caption?: unknown }
): Promise<ContactDTO> {
	const contact = await getContact(user, id);
	if (!contact.photos.some((p) => p.file === file)) throw error(404, 'Photo not found');
	const photos = contact.photos.map((p) => ({
		...p,
		caption: p.file === file && patch.caption !== undefined ? str(patch.caption, 300) : p.caption,
		isPrimary: patch.isPrimary === true ? p.file === file : p.isPrimary
	}));
	const doc = await MementoContact.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { photos } }, { new: true }).lean();
	if (!doc) throw error(404, 'Contact not found');
	return toContact(doc);
}

export async function deletePhoto(user: string, id: string, file: string): Promise<ContactDTO> {
	const contact = await getContact(user, id);
	const target = contact.photos.find((p) => p.file === file);
	if (!target) throw error(404, 'Photo not found');
	const photos = contact.photos.filter((p) => p.file !== file);
	if (target.isPrimary && photos.length) photos[0].isPrimary = true;
	const doc = await MementoContact.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { photos } }, { new: true }).lean();
	await deletePhotoFiles(user, [file]);
	if (!doc) throw error(404, 'Contact not found');
	return toContact(doc);
}

/** Whether `user` holds a record referencing this photo file (a contact photo or a company picture). */
export async function ownsPhoto(user: string, file: string): Promise<boolean> {
	await dbConnect();
	if (await MementoContact.exists({ createdBy: user, 'photos.file': file })) return true;
	if (await MementoEvent.exists({ createdBy: user, 'photos.file': file })) return true;
	return !!(await MementoCompany.exists({ createdBy: user, $or: COMPANY_MEDIA.map((k) => ({ [k]: file })) }));
}

// ---------------------------------------------------------------- events

async function sanitizeEvent(user: string, raw: Lean) {
	const title = str(raw.title, 300);
	if (!title) throw error(400, 'Title required');
	const contactIds = [...new Set(Array.isArray(raw.contactIds) ? raw.contactIds.map(String) : [])].slice(0, 200);
	if (!contactIds.length) throw error(400, 'At least one contact required');
	await requireOwned(MementoContact, user, contactIds, 'contact');
	let companyId: string | null = null;
	if (raw.companyId) {
		if (!isOid(raw.companyId)) throw error(400, 'Unknown company');
		await requireOwned(MementoCompany, user, [raw.companyId], 'company');
		companyId = raw.companyId;
	}
	let projectId: string | null = null;
	if (raw.projectId) {
		if (!isOid(raw.projectId)) throw error(400, 'Unknown project');
		await requireOwned(MementoProject, user, [raw.projectId], 'project');
		projectId = raw.projectId;
	}
	// A company by name (matched or created) — only after every check passed.
	const companyName = str(raw.companyName, 200);
	if (!companyId && companyName) {
		companyId = await resolveCompanyByName(user, companyName, await MementoCompany.find({ createdBy: user }).lean());
	}
	return {
		title,
		type: oneOf(raw.type, EVENT_TYPES) || 'other',
		description: str(raw.description, 20000),
		date: normalizeFuzzy(raw.date),
		location: str(raw.location, 200),
		companyId,
		projectId,
		contactIds,
		tags: tagArr(raw.tags)
	};
}

/**
 * Recompute `lastContactAt` for the given contacts: the latest day of any past
 * dated event (an event's end, clipped to today; future events don't count).
 */
async function refreshLastContact(user: string, ids: string[]): Promise<void> {
	const unique = [...new Set(ids)].filter(isOid);
	if (!unique.length) return;
	const today = todayIso();
	const events = await MementoEvent.find(
		{ createdBy: user, contactIds: { $in: unique }, 'date.start': { $lte: today } },
		{ contactIds: 1, date: 1 }
	).lean();
	const latest = new Map<string, string>();
	for (const e of events) {
		const day = e.date!.end < today ? e.date!.end : today;
		for (const cid of e.contactIds.map(String)) {
			if (!latest.has(cid) || latest.get(cid)! < day) latest.set(cid, day);
		}
	}
	await MementoContact.bulkWrite(
		unique.map((cid) => ({
			updateOne: { filter: { _id: cid, createdBy: user }, update: { $set: { lastContactAt: latest.get(cid) ?? null } } }
		}))
	);
}

export async function getEvent(user: string, id: string): Promise<EventDTO> {
	assertOid(id, 'Event');
	await dbConnect();
	const doc = await MementoEvent.findOne({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Event not found');
	return toEvent(doc);
}

/** Event page: the event, who was there, and pickers for editing it. */
export async function getEventPage(user: string, id: string) {
	const event = await getEvent(user, id);
	const [people, companies, projects, contactNames, eventTags, followUps] = await Promise.all([
		MementoContact.find({ createdBy: user, _id: { $in: event.contactIds } }).lean(),
		listCompanies(user),
		listProjects(user),
		contactLites(user),
		listEventTags(user),
		listFollowUps(user, { eventId: id })
	]);
	return { event, people: people.map(toContact), companies, projects, contactNames, ...eventTags, followUps };
}

export async function createEvent(user: string, raw: Lean): Promise<EventDTO> {
	await dbConnect();
	const data = await sanitizeEvent(user, raw);
	const doc = await MementoEvent.create({ createdBy: user, ...data });
	await refreshLastContact(user, data.contactIds);
	return toEvent(doc.toObject());
}

export async function updateEvent(user: string, id: string, raw: Lean): Promise<EventDTO> {
	assertOid(id, 'Event');
	await dbConnect();
	const before = await MementoEvent.findOne({ _id: id, createdBy: user }).lean();
	if (!before) throw error(404, 'Event not found');
	const data = await sanitizeEvent(user, raw);
	const doc = await MementoEvent.findOneAndUpdate({ _id: id, createdBy: user }, { $set: data }, { new: true }).lean();
	if (!doc) throw error(404, 'Event not found');
	await refreshLastContact(user, [...before.contactIds.map(String), ...data.contactIds]);
	return toEvent(doc);
}

export async function deleteEvent(user: string, id: string): Promise<void> {
	assertOid(id, 'Event');
	await dbConnect();
	const doc = await MementoEvent.findOneAndDelete({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Event not found');
	await deletePhotoFiles(user, (doc.photos ?? []).map((p: Lean) => p.file));
	await MementoFollowUp.updateMany({ createdBy: user, eventId: id }, { $set: { eventId: null } });
	await refreshLastContact(user, doc.contactIds.map(String));
}

// ---------------------------------------------------------------- event photos

const MAX_EVENT_PHOTOS = 40;

export async function addEventPhoto(user: string, id: string, file: string): Promise<EventDTO> {
	const ev = await getEvent(user, id);
	if (ev.photos.length >= MAX_EVENT_PHOTOS) throw error(400, 'Too many photos');
	const doc = await MementoEvent.findOneAndUpdate({ _id: id, createdBy: user }, { $push: { photos: { file, caption: '' } } }, { new: true }).lean();
	if (!doc) throw error(404, 'Event not found');
	return toEvent(doc);
}

export async function deleteEventPhoto(user: string, id: string, file: string): Promise<EventDTO> {
	const ev = await getEvent(user, id);
	if (!ev.photos.some((p) => p.file === file)) throw error(404, 'Photo not found');
	const doc = await MementoEvent.findOneAndUpdate({ _id: id, createdBy: user }, { $pull: { photos: { file } } }, { new: true }).lean();
	await deletePhotoFiles(user, [file]);
	if (!doc) throw error(404, 'Event not found');
	return toEvent(doc);
}

/**
 * A face from an event photo: crop `box` out of the photo and add it to one
 * of my contacts' photos (as the main one if asked, or if they have none).
 */
export async function faceFromEventPhoto(user: string, eventId: string, file: string, raw: Lean): Promise<ContactDTO> {
	const ev = await getEvent(user, eventId);
	if (!ev.photos.some((p) => p.file === file)) throw error(404, 'Photo not found');
	const contactId = String(raw.contactId ?? '');
	assertOid(contactId, 'Contact');
	await getContact(user, contactId); // 404 for anyone not mine
	const box = raw.box ?? {};
	const crop = await cropPhoto(user, file, { x: Number(box.x), y: Number(box.y), w: Number(box.w), h: Number(box.h) });
	try {
		const withPhoto = await addPhoto(user, contactId, crop);
		return raw.primary ? await updatePhoto(user, contactId, crop, { isPrimary: true }) : withPhoto;
	} catch (e) {
		await deletePhotoFiles(user, [crop]);
		throw e;
	}
}

// ---------------------------------------------------------------- follow-ups

async function sanitizeFollowUp(user: string, raw: Lean) {
	const title = str(raw.title, 300);
	if (!title) throw error(400, 'Title required');
	const contactIds = [...new Set(Array.isArray(raw.contactIds) ? raw.contactIds.map(String) : [])].slice(0, 50);
	if (!contactIds.length) throw error(400, 'At least one contact required');
	await requireOwned(MementoContact, user, contactIds, 'contact');
	let eventId: string | null = null;
	if (raw.eventId) {
		if (!isOid(raw.eventId)) throw error(400, 'Unknown event');
		await requireOwned(MementoEvent, user, [raw.eventId], 'event');
		eventId = raw.eventId;
	}
	const due = typeof raw.due === 'string' && isIsoDay(raw.due) ? raw.due : null;
	return { title, contactIds, eventId, due };
}

export async function listFollowUps(user: string, filter: Lean = {}): Promise<FollowUpDTO[]> {
	await dbConnect();
	const docs = await MementoFollowUp.find({ createdBy: user, ...filter }).sort({ done: 1, due: 1, createdAt: 1 }).lean();
	return docs.map(toFollowUp);
}

export async function createFollowUp(user: string, raw: Lean): Promise<FollowUpDTO> {
	await dbConnect();
	const doc = await MementoFollowUp.create({ createdBy: user, ...(await sanitizeFollowUp(user, raw)) });
	return toFollowUp(doc.toObject());
}

export async function updateFollowUp(user: string, id: string, raw: Lean): Promise<FollowUpDTO> {
	assertOid(id, 'Follow-up');
	await dbConnect();
	if (!(await MementoFollowUp.exists({ _id: id, createdBy: user }))) throw error(404, 'Follow-up not found');
	const data = await sanitizeFollowUp(user, raw);
	const doc = await MementoFollowUp.findOneAndUpdate({ _id: id, createdBy: user }, { $set: data }, { new: true }).lean();
	if (!doc) throw error(404, 'Follow-up not found');
	return toFollowUp(doc);
}

/**
 * Tick a follow-up off (or reopen it). With `logEvent`, ticking off also
 * records an event for today with the same people — "done, and it happened".
 */
export async function setFollowUpDone(user: string, id: string, raw: Lean): Promise<FollowUpDTO> {
	assertOid(id, 'Follow-up');
	await dbConnect();
	const before = await MementoFollowUp.findOne({ _id: id, createdBy: user }).lean();
	if (!before) throw error(404, 'Follow-up not found');
	const done = raw.done !== false;
	const set: Lean = { done, doneAt: done ? todayIso() : null };
	if (raw.note !== undefined) set.note = str(raw.note, 5000);
	const doc = await MementoFollowUp.findOneAndUpdate({ _id: id, createdBy: user }, { $set: set }, { new: true }).lean();
	if (!doc) throw error(404, 'Follow-up not found');
	if (done && raw.logEvent) {
		const today = todayIso();
		await createEvent(user, {
			title: str(raw.logEvent, 300) || doc.title,
			type: 'other',
			description: set.note ?? doc.note ?? '',
			date: { precision: 'day', start: today, end: today },
			contactIds: (doc.contactIds ?? []).map(String)
		});
	}
	return toFollowUp(doc);
}

export async function deleteFollowUp(user: string, id: string): Promise<void> {
	assertOid(id, 'Follow-up');
	await dbConnect();
	const res = await MementoFollowUp.deleteOne({ _id: id, createdBy: user });
	if (!res.deletedCount) throw error(404, 'Follow-up not found');
}

// ---------------------------------------------------------------- news

const NEWS_RECENT_DAYS = 45;

/** News for a company, a person (mentioned, or at their current companies), or everything recent. */
export async function listNews(user: string, by: { companyId?: string; contactId?: string; includeDismissed?: boolean } = {}): Promise<NewsItemDTO[]> {
	await dbConnect();
	const q: Lean = { createdBy: user };
	q.status = by.includeDismissed ? { $ne: 'filtered' } : { $nin: ['dismissed', 'filtered'] };
	if (by.companyId) {
		assertOid(by.companyId, 'Company');
		q.companyId = by.companyId;
	} else if (by.contactId) {
		assertOid(by.contactId, 'Contact');
		const c = await MementoContact.findOne({ _id: by.contactId, createdBy: user }, { employment: 1 }).lean();
		if (!c) throw error(404, 'Contact not found');
		const at = (c.employment ?? []).filter((e: Lean) => !e.ended).map((e: Lean) => e.companyId);
		q.$or = [{ mentionedContactIds: by.contactId }, { companyId: { $in: at } }];
		q.createdAt = { $gte: new Date(Date.now() - NEWS_RECENT_DAYS * 86_400_000) };
	} else {
		// Recent, plus anything pinned however old — pinning is how you keep it.
		q.$or = [{ createdAt: { $gte: new Date(Date.now() - NEWS_RECENT_DAYS * 86_400_000) } }, { status: 'pinned' }];
	}
	const docs = await MementoNewsItem.find(q).sort({ publishedAt: -1, createdAt: -1 }).limit(200).lean();
	return docs.map(toNews);
}

export async function setNewsStatus(user: string, id: string, status: unknown): Promise<NewsItemDTO> {
	assertOid(id, 'News');
	await dbConnect();
	const s = oneOf(status, ['new', 'seen', 'dismissed', 'pinned'] as const);
	if (!s) throw error(400, 'Bad status');
	const doc = await MementoNewsItem.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { status: s } }, { new: true }).lean();
	if (!doc) throw error(404, 'News not found');
	return toNews(doc);
}

/** Mark several items seen at once (the digest's "all seen"). */
export async function markNewsSeen(user: string, ids: unknown): Promise<number> {
	await dbConnect();
	const list = (Array.isArray(ids) ? ids : []).map(String).filter(isOid).slice(0, 500);
	const res = await MementoNewsItem.updateMany({ createdBy: user, _id: { $in: list }, status: 'new' }, { $set: { status: 'seen' } });
	return res.modifiedCount;
}

export async function listResearchRuns(user: string, limit = 10): Promise<ResearchRunDTO[]> {
	await dbConnect();
	return (await MementoResearchRun.find({ createdBy: user }).sort({ startedAt: -1 }).limit(limit).lean()).map(toRun);
}

export async function getResearchRun(user: string, id: string): Promise<ResearchRunDTO> {
	assertOid(id, 'Run');
	await dbConnect();
	const doc = await MementoResearchRun.findOne({ _id: id, createdBy: user }).lean();
	if (!doc) throw error(404, 'Run not found');
	return toRun(doc);
}

// ---------------------------------------------------------------- settings & nudges

export async function getSettings(user: string): Promise<MementoSettingsDTO> {
	await dbConnect();
	const doc = await MementoSettings.findOne({ createdBy: user }).lean();
	const base = defaultSettings();
	if (!doc) return base;
	const intervals = { ...base.intervals };
	for (const k of [1, 2, 3, 4, 5]) {
		const v = intInRange(doc.intervals?.[k] ?? doc.intervals?.[String(k)], 1, 3650);
		if (v) intervals[k] = v;
	}
	const r = doc.research ?? {};
	return {
		nudgesEnabled: doc.nudgesEnabled !== false,
		intervals,
		research: { enabled: !!r.enabled, hour: intInRange(r.hour, 0, 23) ?? 4, lang: r.lang === 'en' ? 'en' : 'de' }
	};
}

function intInRange(v: unknown, lo: number, hi: number): number | null {
	const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
	return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
}

export async function updateSettings(user: string, raw: Lean): Promise<MementoSettingsDTO> {
	await dbConnect();
	const intervals: Record<string, number> = {};
	for (const k of [1, 2, 3, 4, 5]) intervals[k] = intInRange(raw.intervals?.[k], 1, 3650) ?? INTERVAL_BY_CLOSENESS[k];
	const set: Lean = { nudgesEnabled: raw.nudgesEnabled !== false, intervals };
	if (raw.research && typeof raw.research === 'object') {
		set.research = {
			enabled: !!raw.research.enabled,
			hour: intInRange(raw.research.hour, 0, 23) ?? 4,
			lang: raw.research.lang === 'en' ? 'en' : 'de'
		};
	}
	await MementoSettings.findOneAndUpdate({ createdBy: user }, { $set: set }, { upsert: true });
	return getSettings(user);
}

/** Snooze the reconnect nudge for `days` (0 clears it). */
export async function snoozeContact(user: string, id: string, days: unknown): Promise<ContactDTO> {
	assertOid(id, 'Contact');
	await dbConnect();
	const n = intInRange(days, 0, 3650);
	if (n === null) throw error(400, 'Bad snooze');
	const until = n ? new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10) : null;
	const doc = await MementoContact.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { 'nudge.snoozedUntil': until } }, { new: true }).lean();
	if (!doc) throw error(404, 'Contact not found');
	return toContact(doc);
}

/** "Logged it": record today's check-in as an event, which resets the clock. */
export async function logCheckIn(user: string, id: string, title: unknown): Promise<EventDTO> {
	assertOid(id, 'Contact');
	await dbConnect();
	if (!(await MementoContact.exists({ _id: id, createdBy: user }))) throw error(404, 'Contact not found');
	await MementoContact.updateOne({ _id: id, createdBy: user }, { $set: { 'nudge.snoozedUntil': null } });
	const today = todayIso();
	return createEvent(user, {
		title: str(title, 300) || 'Check-in',
		type: 'call',
		date: { precision: 'day', start: today, end: today },
		contactIds: [id]
	});
}

// ---------------------------------------------------------------- index

/** The user's whole dataset for client-side search. Only `user`'s records. */
export async function getIndex(user: string): Promise<MementoIndex> {
	await dbConnect();
	const [contacts, companies, projects, events, attributes, settings, followUps, news] = await Promise.all([
		MementoContact.find({ createdBy: user }).lean(),
		MementoCompany.find({ createdBy: user }).lean(),
		MementoProject.find({ createdBy: user }).sort({ name: 1 }).lean(),
		MementoEvent.find({ createdBy: user }).lean(),
		MementoAttributeDef.find({ createdBy: user }).lean(),
		getSettings(user),
		listFollowUps(user),
		listNews(user)
	]);
	return {
		settings,
		followUps,
		news,
		contacts: contacts.map(toContact),
		companies: companies.map(toCompany),
		projects: projects.map(toProject),
		events: events.map(toEvent),
		attributes: attributes.map(toAttribute)
	};
}

// ------------------------------------------------------------------ reports

/**
 * Reports of a company (all but dismissed, newest first), or the ready ones
 * that name a person or have a talking point for them.
 */
export async function listReports(user: string, by: { companyId?: string; contactId?: string }): Promise<ReportDTO[]> {
	await dbConnect();
	const q: Lean = { createdBy: user, status: { $ne: 'dismissed' } };
	if (by.companyId) {
		assertOid(by.companyId, 'Company');
		q.companyId = by.companyId;
	}
	if (by.contactId) {
		assertOid(by.contactId, 'Contact');
		q.status = 'ready';
		q.$or = [{ 'talkingPoints.contactId': by.contactId }, { 'facts.contactId': by.contactId }];
	}
	const docs = await MementoReport.find(q).sort({ year: -1, kind: 1, createdAt: -1 }).limit(by.contactId ? 6 : 30).lean();
	return docs.map(toReport);
}

/** A report added by link or upload, queued for reading. */
export async function createReport(user: string, r: { companyId: string; kind: string; year: number; title: string; url: string; file: string }): Promise<ReportDTO> {
	assertOid(r.companyId, 'Company');
	await dbConnect();
	const doc = await MementoReport.create({ createdBy: user, ...r, title: r.title.slice(0, 500), status: 'queued' });
	return toReport(doc.toObject());
}

export async function getReport(user: string, id: string): Promise<ReportDTO> {
	assertOid(id, 'Report');
	await dbConnect();
	const d = await MementoReport.findOne({ _id: id, createdBy: user }).lean();
	if (!d) throw error(404, 'Report not found');
	return toReport(d);
}

/** The stored PDF's file name of my report ('' for a linked one). */
export async function reportFile(user: string, id: string): Promise<string> {
	assertOid(id, 'Report');
	await dbConnect();
	const d = await MementoReport.findOne({ _id: id, createdBy: user }, { file: 1 }).lean();
	if (!d) throw error(404, 'Report not found');
	return d.file ?? '';
}

/** "Not this one": a suggestion is kept as dismissed so it is never suggested again. */
export async function dismissReport(user: string, id: string): Promise<void> {
	assertOid(id, 'Report');
	await dbConnect();
	const d = await MementoReport.findOneAndUpdate({ _id: id, createdBy: user }, { $set: { status: 'dismissed', facts: [], talkingPoints: [], summary: '' } }).lean();
	if (!d) throw error(404, 'Report not found');
	if (d.file) await deleteReportPdf(user, d.file);
}

export async function deleteReport(user: string, id: string): Promise<void> {
	assertOid(id, 'Report');
	await dbConnect();
	const d = await MementoReport.findOneAndDelete({ _id: id, createdBy: user }).lean();
	if (!d) throw error(404, 'Report not found');
	if (d.file) await deleteReportPdf(user, d.file);
}
