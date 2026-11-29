/**
 * Quick add: turn what arrives at /memento/new — a pasted or scanned LinkedIn
 * link, a share from the LinkedIn app (title / text / url), or the bookmarklet
 * (name, headline) — into a pre-filled contact. Nothing is fetched from
 * LinkedIn: we only read what we were handed.
 */

export interface QuickAdd {
	linkedinUrl: string;
	given: string;
	family: string;
	role: string;
	companyName: string;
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
	const headline = (p.get('role') ?? p.get('headline') ?? '').trim();
	const { role, companyName } = splitHeadline(headline);
	const company = (p.get('company') ?? '').trim() || companyName;
	if (!linkedinUrl && !name) return null;
	return { linkedinUrl, ...splitName(name), role, companyName: company };
}
