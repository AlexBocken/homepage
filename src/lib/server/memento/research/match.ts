/**
 * Which of my contacts an article is about. Deterministic on purpose: the
 * model only *lists* names it saw; whether a name is one of my contacts is
 * decided here, so a hallucinated or half-matching name can't attach news to
 * the wrong person.
 */
import { fold, tokenScore } from '#lib/memento/text.ts';

export interface PersonRef {
	id: string;
	given: string;
	family: string;
	aliases: string[];
}

const words = (s: string) => fold(s).split(' ').filter(Boolean);

/** Both given and family name appear, adjacent, in either order ("Lena Brunner", "Brunner, Lena"). */
function inText(text: string, given: string, family: string): boolean {
	const g = words(given);
	const f = words(family);
	if (!g.length || !f.length) return false;
	const t = ` ${fold(text)} `;
	return t.includes(` ${[...g, ...f].join(' ')} `) || t.includes(` ${[...f, ...g].join(' ')} `) || t.includes(` ${[g[0], ...f].join(' ')} `);
}

/** A name the model extracted that is clearly this person (close on both given and family name). */
function sameName(name: string, p: PersonRef): boolean {
	const n = words(name);
	const g = words(p.given)[0];
	const f = words(p.family);
	if (!g || !f.length || n.length < 2) return false;
	const famOk = f.every((fw) => n.some((w) => tokenScore(fw, w) >= 0.8));
	const givenOk = n.some((w) => tokenScore(g, w) >= 0.8 || w === g[0]);
	return famOk && givenOk;
}

export function matchPeople(text: string, extractedNames: string[], people: PersonRef[]): string[] {
	const ids = new Set<string>();
	for (const p of people) {
		const names = [[p.given, p.family], ...p.aliases.map((a) => [a, p.family])];
		if (names.some(([g, f]) => inText(text, g, f)) || extractedNames.some((n) => sameName(n, p))) ids.add(p.id);
	}
	return [...ids];
}
