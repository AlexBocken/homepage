/**
 * Memento shared types and preset vocabularies (client + server).
 *
 * The DTOs are what the API and page loads hand the client: plain JSON, ids as
 * strings, no `createdBy` (the client only ever sees its own user's records).
 */
import type { FuzzyDate } from './fuzzyDate';

export const RELATIONSHIP_TYPES = [
	'client',
	'partner',
	'supplier',
	'colleague',
	'mentor',
	'mentee',
	'recruiter',
	'investor',
	'friend',
	'other'
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const STATUSES = ['active', 'dormant', 'lost_touch'] as const;
export type ContactStatus = (typeof STATUSES)[number];

export const EVENT_TYPES = ['meeting', 'call', 'meal', 'conference', 'deal', 'gift', 'favour', 'milestone', 'other'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Seniority within a company, for "same level" across branches of an org chart. */
export const LEVELS = ['exec', 'head', 'director', 'manager', 'specialist'] as const;
export type Level = (typeof LEVELS)[number];

/** How two people are connected (symmetric: stored once, shown on both). */
export const LINK_KINDS = ['works_with', 'partner', 'family', 'friend', 'other'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const PROJECT_STATUSES = ['proposal', 'active', 'done', 'lost'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** Which side of a project a person was on. */
export const PROJECT_SIDES = ['firm', 'client', 'partner'] as const;
export type ProjectSide = (typeof PROJECT_SIDES)[number];

export const CHANNEL_KINDS = ['email', 'phone', 'url', 'address'] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

export const DATE_KINDS = ['birthday', 'anniversary', 'other'] as const;
export type DateKind = (typeof DATE_KINDS)[number];

export const ATTRIBUTE_KINDS = ['text', 'select', 'multiselect'] as const;
export type AttributeKind = (typeof ATTRIBUTE_KINDS)[number];

/** Structured appearance choices; free-text fields (hair, eyes…) have none. */
export const AGE_RANGES = ['20s', '30s', '40s', '50s', '60s', '70plus'] as const;
export const HEIGHTS = ['short', 'average', 'tall'] as const;
export const BUILDS = ['slim', 'average', 'athletic', 'heavy'] as const;
export const GLASSES = ['none', 'sometimes', 'always'] as const;

export interface Photo {
	file: string;
	caption: string;
	isPrimary: boolean;
}

export interface Employment {
	companyId: string;
	role: string;
	from: FuzzyDate | null;
	to: FuzzyDate | null;
	/** Ended (possibly with an unknown `to`). Not ended = current job. */
	ended: boolean;
	/** Solid reporting line in this job: one of my contacts. */
	reportsTo: string | null;
	/** Dotted (secondary) lines in this job. */
	dottedTo: string[];
	level: Level | '';
}

/** A contact's part in one of my projects (stored on the contact, like jobs). */
export interface ProjectRole {
	projectId: string;
	role: string;
	side: ProjectSide;
}

/** A connection to another of my contacts, stored on one of the two. */
export interface ContactLink {
	contactId: string;
	kind: LinkKind;
	note: string;
}

export interface Channel {
	kind: ChannelKind;
	value: string;
	label: string;
}

export interface RememberDate {
	kind: DateKind;
	label: string;
	month: number;
	day: number;
	year: number | null;
}

export interface Appearance {
	ageRange: string;
	height: string;
	build: string;
	hair: string;
	eyes: string;
	glasses: string;
	facialHair: string;
	recogniseBy: string;
}

export interface CustomValue {
	defId: string;
	value: string | string[];
}

export interface ContactDTO {
	_id: string;
	name: { given: string; family: string; display: string };
	aliases: string[];
	pronunciation: string;
	photos: Photo[];
	employment: Employment[];
	projects: ProjectRole[];
	links: ContactLink[];
	channels: Channel[];
	linkedinUrl: string;
	met: { date: FuzzyDate | null; place: string; occasion: string; introducedBy: string | null };
	relationshipType: RelationshipType | '';
	closeness: number | null;
	status: ContactStatus | '';
	location: { city: string; country: string };
	nationality: string[];
	languages: string[];
	appearance: Appearance;
	custom: CustomValue[];
	tags: string[];
	notes: string;
	dates: RememberDate[];
	nudge: { enabled: boolean; intervalDays: number | null; snoozedUntil?: string | null };
	/** Most recent past event day, `YYYY-MM-DD`, or null. Derived. */
	lastContactAt: string | null;
	archived: boolean;
	/** A placeholder: someone I know of (for the org chart) but haven't met. */
	stub: boolean;
	createdAt: string;
	updatedAt: string;
}

export interface CompanyDTO {
	_id: string;
	name: string;
	aliases: string[];
	website: string;
	industry: string;
	location: string;
	notes: string;
	tags: string[];
	/** Cover picture (photo file), shown on the company page. */
	image: string;
	/** Logo for light backgrounds, and an optional one for dark mode. */
	icon: string;
	iconDark: string;
	/** News research: 'auto' = while it's the client of an active or proposed project. */
	newsWatch?: NewsWatch;
}

export const NEWS_WATCH = ['auto', 'on', 'off'] as const;
export type NewsWatch = (typeof NEWS_WATCH)[number];

/** A news item from client research: summary and link only. */
export interface NewsItemDTO {
	_id: string;
	companyId: string;
	url: string;
	title: string;
	source: string;
	publishedAt: string | null;
	summary: string;
	category: string;
	relevance: number;
	mentionedContactIds: string[];
	talkingPoints: { contactId: string; text: string }[];
	status: 'new' | 'seen' | 'dismissed' | 'pinned';
	createdAt: string;
}

export interface ResearchRunDTO {
	_id: string;
	trigger: 'manual' | 'nightly';
	status: 'running' | 'done' | 'failed';
	startedAt: string;
	finishedAt: string | null;
	companyIds: string[];
	found: number;
	read: number;
	kept: number;
	problems: string[];
}

export const REPORT_KINDS = ['annual', 'interim'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const REPORT_FACT_KINDS = ['figure', 'strategy', 'outlook', 'relevant', 'risk', 'leadership'] as const;
export type ReportFactKind = (typeof REPORT_FACT_KINDS)[number];

/** One checked fact from a report, with the page it is on. */
export interface ReportFactDTO {
	kind: ReportFactKind;
	text: string;
	/** Key figures: label, value and the change against the year before. */
	label: string;
	value: string;
	change: string;
	/** Leadership: a person on the board or executive board. */
	name: string;
	role: string;
	contactId: string | null;
	page: number;
}

/** An annual / half-year report and the brief read from it. */
export interface ReportDTO {
	_id: string;
	companyId: string;
	kind: ReportKind;
	year: number;
	title: string;
	url: string;
	/** An uploaded PDF (served privately), rather than a link. */
	hasFile: boolean;
	status: 'suggested' | 'queued' | 'reading' | 'ready' | 'failed' | 'dismissed';
	pages: number;
	progress: { done: number; total: number };
	summary: string;
	facts: ReportFactDTO[];
	talkingPoints: { contactId: string; text: string }[];
	problems: string[];
	readAt: string | null;
	createdAt: string;
}

/** The company picture slots that take an upload. */
export const COMPANY_MEDIA = ['image', 'icon', 'iconDark'] as const;
export type CompanyMediaSlot = (typeof COMPANY_MEDIA)[number];

/** An engagement: a client, topics, a period, and the people on it. */
export interface ProjectDTO {
	_id: string;
	name: string;
	/** Code names and other names it goes by. */
	aliases: string[];
	clientId: string | null;
	topics: string[];
	period: FuzzyDate | null;
	status: ProjectStatus | '';
	location: string;
	notes: string;
	/** My own part in it: `involved` with an optional role. */
	me: { involved: boolean; role: string };
}

/**
 * What the project form submits. The client may be named by id (one of my
 * companies) or by `clientName`, which the server matches or creates.
 */
export type ProjectInput = Omit<ProjectDTO, '_id' | 'clientId'> & { clientId?: string | null; clientName?: string };

export interface EventDTO {
	_id: string;
	title: string;
	type: EventType;
	description: string;
	date: FuzzyDate | null;
	location: string;
	companyId: string | null;
	projectId: string | null;
	contactIds: string[];
	tags: string[];
	photos: { file: string; caption: string }[];
}

/** A small to-do about one or more people, optionally from an event. */
export interface FollowUpDTO {
	_id: string;
	title: string;
	contactIds: string[];
	eventId: string | null;
	/** `YYYY-MM-DD` or null. */
	due: string | null;
	done: boolean;
	doneAt: string | null;
	/** What came of it, written when ticking it off. */
	note: string;
	createdAt: string;
}

/** Per-user Memento settings. */
export interface MementoSettingsDTO {
	/** Global switch for "time to reconnect". */
	nudgesEnabled: boolean;
	/** Default reconnect interval in days by closeness 1–5. */
	intervals: Record<number, number>;
	/** Client research: nightly on/off, hour (server time), summary language. */
	research: { enabled: boolean; hour: number; lang: 'de' | 'en' };
}

export interface AttributeDefDTO {
	_id: string;
	label: string;
	kind: AttributeKind;
	options: string[];
}

/** The whole per-user dataset the search page works from. */
export interface MementoIndex {
	contacts: ContactDTO[];
	companies: CompanyDTO[];
	projects: ProjectDTO[];
	events: EventDTO[];
	attributes: AttributeDefDTO[];
	settings?: MementoSettingsDTO;
	followUps?: FollowUpDTO[];
	/** Recent news (not dismissed), for search and the digest. */
	news?: NewsItemDTO[];
}

/**
 * What the contact form submits. Employment may name a company by id (one of
 * mine) or by `companyName`, which the server matches or creates.
 */
export type ContactInput = Omit<ContactDTO, '_id' | 'photos' | 'lastContactAt' | 'createdAt' | 'updatedAt' | 'employment' | 'projects'> & {
	/** A company by id or `companyName`; a manager by id or `reportsToName` (a new placeholder). */
	employment: (Omit<Employment, 'companyId'> & { companyId?: string | null; companyName?: string; reportsToName?: string })[];
	/** A project by id (one of mine) or by `projectName`, matched or created. */
	projects: (Omit<ProjectRole, 'projectId'> & { projectId?: string | null; projectName?: string })[];
};

export const emptyAppearance = (): Appearance => ({
	ageRange: '',
	height: '',
	build: '',
	hair: '',
	eyes: '',
	glasses: '',
	facialHair: '',
	recogniseBy: ''
});

export function emptyContactInput(): ContactInput {
	return {
		name: { given: '', family: '', display: '' },
		aliases: [],
		pronunciation: '',
		employment: [],
		projects: [],
		links: [],
		channels: [],
		linkedinUrl: '',
		met: { date: null, place: '', occasion: '', introducedBy: null },
		relationshipType: '',
		closeness: null,
		status: 'active',
		location: { city: '', country: '' },
		nationality: [],
		languages: [],
		appearance: emptyAppearance(),
		custom: [],
		tags: [],
		notes: '',
		dates: [],
		nudge: { enabled: true, intervalDays: null },
		archived: false,
		stub: false
	};
}

/** Display name: explicit display name, else "given family". */
export function contactName(c: Pick<ContactDTO, 'name'>): string {
	return c.name.display || [c.name.given, c.name.family].filter(Boolean).join(' ');
}

/** The primary photo (or the first, should none be flagged). */
export function primaryPhoto(c: Pick<ContactDTO, 'photos'>): Photo | null {
	return c.photos.find((p) => p.isPrimary) ?? c.photos[0] ?? null;
}

/** Current (not ended) employment entries. */
export function currentJobs(c: Pick<ContactDTO, 'employment'>): Employment[] {
	return c.employment.filter((e) => !e.ended);
}

export const photoUrl = (file: string, thumb = false) => `/api/memento/photos/${encodeURIComponent(file)}${thumb ? '?thumb=1' : ''}`;

/** Normalise a tag: trimmed, lowercased, inner whitespace → '-'. */
export function normalizeTag(t: string): string {
	return t.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 60);
}

export function emptyProjectInput(): ProjectInput {
	return {
		name: '',
		aliases: [],
		clientId: null,
		clientName: '',
		topics: [],
		period: null,
		status: 'active',
		location: '',
		notes: '',
		me: { involved: false, role: '' }
	};
}

/**
 * A tag's colour, derived from its name (like paperless, minus the picker):
 * a stable hue in 0–359, spread with the golden angle so similar names still
 * land far apart. Rendered through `.m-tag.hued` in OKLCH, so every hue has
 * the same perceived lightness in both themes.
 */
export function tagHue(tag: string): number {
	let h = 2166136261;
	for (const ch of normalizeTag(tag)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
	return Math.round((h % 997) * 137.508) % 360;
}

/** Inline style carrying a tag's hue, for `class="m-tag hued"`. */
export const tagStyle = (tag: string) => `--tag-h: ${tagHue(tag)}`;

/** Tags in use across lists of tags: most used first (then A–Z), with counts — for tag pills. */
export function tagUsage(lists: string[][]): { tags: string[]; counts: Record<string, number> } {
	const counts: Record<string, number> = {};
	for (const list of lists) for (const tg of list) counts[tg] = (counts[tg] ?? 0) + 1;
	return { tags: Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b)), counts };
}

/** Default reconnect interval (days) by closeness; a contact may override it. */
export const INTERVAL_BY_CLOSENESS: Record<number, number> = { 1: 365, 2: 270, 3: 180, 4: 90, 5: 60 };

export const defaultSettings = (): MementoSettingsDTO => ({
	nudgesEnabled: true,
	intervals: { ...INTERVAL_BY_CLOSENESS },
	research: { enabled: false, hour: 4, lang: 'de' }
});

type NudgeSubject = Pick<ContactDTO, 'nudge' | 'archived' | 'lastContactAt' | 'met' | 'createdAt' | 'closeness'> & { stub?: boolean };

/**
 * Days past the reconnect interval (positive = overdue), or null when the
 * contact isn't nudged at all (switched off, archived, placeholder, snoozed).
 */
export function overdueDays(c: NudgeSubject, now = new Date(), settings: MementoSettingsDTO = defaultSettings()): number | null {
	if (!settings.nudgesEnabled || !c.nudge.enabled || c.archived || c.stub) return null;
	const today = now.toISOString().slice(0, 10);
	if (c.nudge.snoozedUntil && c.nudge.snoozedUntil >= today) return null;
	const since = c.lastContactAt ?? c.met.date?.end ?? c.createdAt.slice(0, 10);
	if (!since) return null;
	const days = (now.getTime() - new Date(since).getTime()) / 86_400_000;
	const interval = c.nudge.intervalDays ?? settings.intervals[c.closeness ?? 1] ?? INTERVAL_BY_CLOSENESS[c.closeness ?? 1];
	return Math.floor(days - interval);
}

/** Whether it's time to get back in touch with `c`. */
export function isOverdue(c: NudgeSubject, now = new Date(), settings?: MementoSettingsDTO): boolean {
	const d = overdueDays(c, now, settings);
	return d !== null && d > 0;
}
