/**
 * Pretty, self-healing URLs for Memento detail pages:
 *
 *   /memento/c/johanna-peterson-8f3a91c2
 *   /memento/companies/sbb-1b77e0d4
 *   /memento/projects/website-relaunch-03c9aa51
 *
 * The trailing short id — the last 8 hex chars of the ObjectId — is the only
 * load-bearing part; the name slug is decoration. Any param that ends in a short
 * id (stale slug after a rename, no slug at all) or in a full 24-char ObjectId
 * (old links, push notifications) resolves to the record, and the server then
 * redirects to the canonical form. So a caller that only holds an id can keep
 * linking with it and still land on the pretty URL.
 *
 * Why the tail of the ObjectId: it is the per-process counter plus one random
 * byte, so ids minted by the same server never share it, and across processes a
 * clash needs 32 random bits to line up within one user's records. Should it
 * ever happen, the resolver breaks the tie on the name slug.
 */
import { slugify } from '#lib/fitness/prettyUrl.ts';

export const SHORT_ID_LEN = 8;

const FULL_RE = /(?:^|-)([0-9a-f]{24})$/i;
const SHORT_RE = new RegExp(`(?:^|-)([0-9a-f]{${SHORT_ID_LEN}})$`, 'i');

export function shortId(id: string): string {
	return String(id).slice(-SHORT_ID_LEN).toLowerCase();
}

/** Canonical route param: `name-slug-<shortid>`, or the bare short id without a name. */
export function slugParam(id: string, name?: string | null): string {
	const slug = name ? slugify(name) : '';
	const sid = shortId(id);
	return slug ? `${slug}-${sid}` : sid;
}

/** What a route param points at: a full ObjectId, a short id, or nothing usable. */
export function parseParam(param: string): { full: string } | { short: string } | null {
	const full = FULL_RE.exec(param);
	if (full) return { full: full[1].toLowerCase() };
	const short = SHORT_RE.exec(param);
	if (short) return { short: short[1].toLowerCase() };
	return null;
}

/** The slug part of a param (everything before the id), for tie-breaking. */
export function slugOf(param: string): string {
	return FULL_RE.test(param) ? param.replace(FULL_RE, '') : param.replace(SHORT_RE, '');
}
