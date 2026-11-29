/**
 * Text matching primitives shared by search and the query language: folding
 * (case + diacritics), tokenising and a bounded fuzzy token score.
 */

/** Lowercase, strip diacritics, non-alphanumerics → space. Length-preserving for precomposed input. */
export function fold(s: string): string {
	return s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ');
}

export function tokenize(s: string): string[] {
	return fold(s).split(' ').filter(Boolean);
}

/** Levenshtein distance, giving up (returning max+1) once it exceeds `max`. */
export function editDistance(a: string, b: string, max: number): number {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		let rowMin = i;
		for (let j = 1; j <= b.length; j++) {
			const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			cur.push(v);
			if (v < rowMin) rowMin = v;
		}
		if (rowMin > max) return max + 1;
		prev = cur;
	}
	return prev[b.length];
}

const allowedEdits = (len: number) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

/** How well query token `q` matches document token `t` (0 = not at all). */
export function tokenScore(q: string, t: string): number {
	if (q === t) return 1;
	if (q.length >= 2 && t.startsWith(q)) return 0.8;
	const max = allowedEdits(q.length);
	if (!max) return 0;
	if (editDistance(q, t, max) <= max) return 0.55;
	// Fuzzy prefix: "stef" against "stephanie"
	if (t.length > q.length && editDistance(q, t.slice(0, q.length), max) <= max) return 0.45;
	return 0;
}

/** A piece of searchable text, pre-folded. */
export interface Segment {
	text: string;
	folded: string;
	tokens: string[];
}

export function segment(text: string): Segment {
	const folded = fold(text);
	return { text, folded, tokens: folded.split(' ').filter(Boolean) };
}

/** Where a hit came from, for the "why it matched" snippet. */
export type SearchField = 'name' | 'company' | 'projects' | 'tags' | 'appearance' | 'notes' | 'events';

/** How much a match in each kind of text counts: a name beats an event note. */
export const FIELD_BOOST: Record<SearchField, number> = {
	name: 5,
	company: 3,
	projects: 3,
	tags: 3,
	appearance: 2,
	notes: 1.5,
	events: 1
};

export interface Seg extends Segment {
	field: SearchField;
}
