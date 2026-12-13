import type { PageServerLoad } from './$types';
import { canonSlug, canonEntry } from '#lib/faith/bibleCanon.ts';
import { chapterCount } from '#lib/faith/readingPlan.ts';
import { errorWithVerse } from '#lib/server/errorQuote.ts';
import { authorChapters, chapterText, fatherFor, verseExcerpts, type Entry } from '#lib/server/commentary.ts';
import { PREFS_COOKIE, defaultPrefs, parsePrefs } from '#lib/faith/biblePrefs.ts';

/**
 * One commentator's text on one chapter: a homily or exposition (NPNF),
 * Haydock's chapter notes — and under it his excerpts on the single verses,
 * the ones the discs in the reader open. That is what makes the page the
 * disc's destination for a reader without script: every commentator with a
 * disc in the chapter has a page here. Prefaces to a book have their page
 * under the book.
 */
export const load: PageServerLoad = async ({ params, parent, fetch, url, cookies }) => {
	const slug = canonSlug(params.book);
	const chapter = Number(params.chapter);
	const author = params.author;
	if (!slug || !Number.isInteger(chapter) || chapter < 1 || chapter > chapterCount(slug) + 6 || !/^[a-z0-9-]{1,48}$/.test(author)) {
		await errorWithVerse(fetch, url.pathname, 404, 'Not found');
	}
	const { lang } = await parent();
	const commentaryLang = lang === 'en' ? 'en' : lang === 'la' ? 'la' : 'de';
	const { langs } = parsePrefs(cookies.get(PREFS_COOKIE), defaultPrefs(lang, { latin: true, english: true }));
	const [father, entries, excerpts, chapters] = await Promise.all([
		fatherFor(author),
		chapterText(slug!, chapter, author, commentaryLang, langs),
		verseExcerpts(slug!, chapter, author, commentaryLang, langs),
		authorChapters(slug!, author)
	]);
	if (!father || (entries.length === 0 && excerpts.length === 0)) {
		await errorWithVerse(fetch, url.pathname, 404, 'Not found');
	}
	const i = chapters.indexOf(chapter);
	return {
		bibleLang: params.bible,
		slug: slug!,
		chapter,
		bookName: canonEntry(slug!)?.[lang === 'la' ? 'la' : lang === 'en' ? 'en' : 'de'] ?? slug!,
		father: { id: father!.id, name: father!.name, saint: !!father!.saint, died: father!.died, group: father!.group, portrait: father!.portrait ? { artist: father!.portrait.artist, title: father!.portrait.title, year: father!.portrait.year } : null },
		entries,
		excerpts,
		intro: [] as Entry[],
		prev: i > 0 ? chapters[i - 1] : null,
		next: i >= 0 && i < chapters.length - 1 ? chapters[i + 1] : null
	};
};
