/**
 * Quick add: turn what arrives at /memento/new — a pasted or scanned LinkedIn
 * link, a share from the LinkedIn app (title / text / url), or the bookmarklet
 * (name, headline, position, company, photo) — into a pre-filled contact.
 * Nothing is fetched from LinkedIn's pages: we only read what we were handed.
 * The one exception is the profile photo, fetched from LinkedIn's image CDN on
 * save, and only when the user keeps it.
 */

import { fuzzyFromInput, type FuzzyDate } from './fuzzyDate';

/** One job from the profile's Experience section. */
export interface QuickJob {
	role: string;
	companyName: string;
	from: FuzzyDate | null;
	to: FuzzyDate | null;
	ended: boolean;
}

export interface QuickAdd {
	linkedinUrl: string;
	given: string;
	family: string;
	role: string;
	companyName: string;
	/** The position has an end date (the person's latest job, but a past one). */
	ended: boolean;
	/** A profile photo on LinkedIn's image CDN, or ''. */
	photoUrl: string;
	/** Every job the profile shows, newest first (the first is role/companyName above). */
	jobs: QuickJob[];
}

const MONTHS: [RegExp, number][] = [
	[/^(jan|janv|j\u00e4n|gen)/, 1],
	[/^(feb|f\u00e9v|fev)/, 2],
	[/^(mar|m\u00e4r|maerz|mrz)/, 3],
	[/^(apr|avr)/, 4],
	[/^(may|mai|mag)/, 5],
	[/^(jun|juin|giu)/, 6],
	[/^(jul|juil|lug)/, 7],
	[/^(aug|ao\u00fb|aou|ago)/, 8],
	[/^(sep|set)/, 9],
	[/^(oct|okt|ott)/, 10],
	[/^nov/, 11],
	[/^(dec|dez|d\u00e9c|dic)/, 12]
];

/** "Jul 2019" / "März 2022" / "2008" → a month or year; anything else → null. */
function linkedinDate(s: string): FuzzyDate | null {
	const y = /\b(19|20)\d\d\b/.exec(s)?.[0];
	if (!y) return null;
	const word = s.toLowerCase().replace(/[^a-z\u00e0-\u00ff]+/g, ' ').trim().split(' ')[0] ?? '';
	const mo = word ? MONTHS.find(([re]) => re.test(word))?.[1] : undefined;
	return mo ? fuzzyFromInput('month', `${y}-${String(mo).padStart(2, '0')}`) : fuzzyFromInput('year', y);
}

/** "Jul 2019 - Jul 2026 · 7 yrs 1 mo" / "2008 – 2016" / "Mar 2022 - Present" → from, to, ended. */
export function linkedinRange(d: string): { from: FuzzyDate | null; to: FuzzyDate | null; ended: boolean } {
	const [span] = d.split(/\s+\u00b7\s+/);
	const [a, b] = span.split(/\s+[-\u2013\u2014]\s+/);
	const from = linkedinDate(a ?? '');
	const to = b ? linkedinDate(b) : null;
	// No end, or "Present" / "heute" / …: a current job. A lone date: we can't tell.
	return { from, to, ended: !!to };
}

/** The bookmarklet's `jobs` parameter: JSON [{ r: role, c: company, d: dates }]. */
function parseJobs(raw: string | null): QuickJob[] {
	if (!raw) return [];
	try {
		const list = JSON.parse(raw);
		if (!Array.isArray(list)) return [];
		return list
			.slice(0, 15)
			.map((j) => ({ role: String(j?.r ?? '').trim().slice(0, 200), companyName: String(j?.c ?? '').trim().slice(0, 200), ...linkedinRange(String(j?.d ?? '')) }))
			.filter((j) => j.role || j.companyName);
	} catch {
		return [];
	}
}

/** Only LinkedIn's image CDN over https: the server fetches this address. */
export function linkedinPhoto(s: string | null | undefined): string {
	try {
		const u = new URL(s ?? '');
		return u.protocol === 'https:' && (u.hostname === 'media.licdn.com' || u.hostname.endsWith('.licdn.com')) && !u.username && !u.port ? u.toString() : '';
	} catch {
		return '';
	}
}

const LI = /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)/i;

/** The canonical profile URL, or '' if `s` holds none. */
export function linkedinFromText(s: string | null | undefined): string {
	const mt = LI.exec(s ?? '');
	return mt ? `https://www.linkedin.com/in/${decodeURIComponent(mt[1]).toLowerCase()}` : '';
}

const cap = (w: string) => (w ? w[0].toLocaleUpperCase() + w.slice(1) : w);

/** "lena-brunner-1a2b3c4d" → "Lena Brunner" (drops the trailing id LinkedIn adds). */
export function nameFromSlug(url: string): string {
	const slug = /\/in\/([^/?#]+)/.exec(url)?.[1] ?? '';
	const parts = decodeURIComponent(slug).split('-').filter(Boolean);
	while (parts.length > 1 && /\d/.test(parts[parts.length - 1])) parts.pop();
	return parts.map(cap).join(' ');
}

/** A name from a shared title or text, if it looks like one. */
function nameFromShare(title: string, text: string): string {
	const t = title
		.replace(/^\(\d+\)\s*/, '')
		.replace(/\s*[|–-]\s*LinkedIn.*$/i, '')
		.trim();
	if (t && t.split(/\s+/).length <= 5 && !/https?:/.test(t)) return t;
	// "Check out Lena Brunner's profile on LinkedIn" / "… das Profil von Lena Brunner …"
	const mt =
		/(?:check out|see)\s+(.+?)(?:’s|'s)\s+profile/i.exec(text) ?? /profil von\s+(.+?)(?:\s+(?:auf|bei)\s+linkedin|[.:!]|$)/i.exec(text);
	return mt ? mt[1].trim() : '';
}

/** "Head of IAM at SBB" / "… bei SBB" / "… @ SBB" → role + company. */
export function splitHeadline(h: string): { role: string; companyName: string } {
	const s = h.replace(/\s+/g, ' ').trim();
	const mt = /^(.*?)\s+(?:at|bei|@|chez|presso)\s+(.+)$/i.exec(s);
	if (mt) return { role: mt[1].trim(), companyName: mt[2].split(/\s*[|·]\s*/)[0].trim() };
	return { role: s.split(/\s*[|·]\s*/)[0], companyName: '' };
}

function splitName(full: string): { given: string; family: string } {
	const parts = full.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
	if (parts.length < 2) return { given: parts[0] ?? '', family: '' };
	const family = parts.pop()!;
	return { given: parts.join(' '), family };
}

/** Read the query string of /memento/new. Null when there's nothing to pre-fill. */
export function parseQuickAdd(p: URLSearchParams): QuickAdd | null {
	const title = p.get('title') ?? '';
	const text = p.get('text') ?? '';
	const linkedinUrl = linkedinFromText(p.get('linkedin')) || linkedinFromText(p.get('url')) || linkedinFromText(text) || linkedinFromText(title);
	const name = (p.get('name') ?? '').trim() || nameFromShare(title, text) || (linkedinUrl ? nameFromSlug(linkedinUrl) : '');
	const headline = (p.get('headline') ?? p.get('role') ?? '').trim();
	const fromHeadline = splitHeadline(headline);
	// The current position (from Experience) beats the headline, which is often a slogan.
	const position = (p.get('position') ?? '').trim();
	const company = (p.get('company') ?? '').trim() || fromHeadline.companyName;
	if (!linkedinUrl && !name) return null;
	const jobs = parseJobs(p.get('jobs'));
	return {
		linkedinUrl,
		...splitName(name),
		role: position || fromHeadline.role,
		companyName: company,
		ended: jobs[0]?.ended ?? p.get('ended') === '1',
		photoUrl: linkedinPhoto(p.get('photo')),
		jobs
	};
}
