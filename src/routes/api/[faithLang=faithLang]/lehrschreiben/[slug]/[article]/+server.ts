import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { articles } from '#lib/server/magisterium.ts';
import { addressed } from '#lib/faith/councilText.ts';
import { entryOf } from '#lib/faith/magisterium.ts';
import { magisteriumPath } from '#lib/faith/magisteriumTypes.ts';
import { parseRange } from '#lib/faith/councilTypes.ts';
import { langFromFaithSlug } from '#lib/js/faithI18n.ts';

// GET /api/glaube/lehrschreiben/centesimus-annus/24 — one article of a papal
// document, or a short run, for the hover peek behind the citation. The notes
// are left out, as they are in a Catechism peek.
const MOST = 4;

export const GET: RequestHandler = async ({ params, setHeaders }) => {
	const entry = entryOf(params.slug);
	if (!entry) return error(400, 'no such document');
	const range = parseRange(params.article, entry.articles);
	if (!range) return error(400, 'not an article number');
	const lang = langFromFaithSlug(params.faithLang);

	const found = await articles(lang, params.slug, range.from, Math.min(range.to, range.from + MOST - 1));
	if (!found) return Response.json({ missing: true, reference: params.article }, { status: 404 });

	setHeaders({ 'Cache-Control': 'public, max-age=86400' });
	return Response.json({
		label: `${entry.title} ${range.from}${range.to !== range.from ? `-${range.to}` : ''}`,
		where: found.document.subtitle || entry.title,
		// Where the reader's own edition numbers nothing, the peek is answering
		// out of another one; the way in has to lead to that one, not to a
		// paragraph of the same number in a text that never had articles.
		goto: `${magisteriumPath(found.lang, params.slug)}?r=${range.from}-${range.to}#a${range.from}`,
		paragraphs: found.articles.map((a) => ({ n: a.n, html: addressed(a.html) })),
		more: range.to > range.from + MOST - 1
	});
};
