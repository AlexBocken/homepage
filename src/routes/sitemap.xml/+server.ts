import type { RequestHandler } from './$types';
import { ARGUMENTS, POS_ARGUMENTS } from '#lib/data/apologetik.ts';
import { validPrayerSlugs } from '#lib/data/prayerSlugs.ts';
import { HIKES } from '#lib/data/hikes.generated.ts';
import { availableBooks, bookSummary } from '#lib/server/bibleBooks.ts';
import { allAuthors, chapterPages } from '#lib/server/commentary.ts';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';

const SITE = 'https://bocken.org';
const BUILD_LASTMOD = new Date().toISOString().slice(0, 10);

type ImageEntry = { loc: string; title?: string; caption?: string };
type Url = {
	loc: string;
	lastmod?: string;
	changefreq?: string;
	priority?: number;
	alternates?: { hreflang: string; href: string }[];
	images?: ImageEntry[];
};

function xmlEscape(s: string): string {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function renderImage(img: ImageEntry): string {
	const parts = [
		`    <image:image>`,
		`      <image:loc>${xmlEscape(img.loc)}</image:loc>`,
		img.title ? `      <image:title>${xmlEscape(img.title)}</image:title>` : '',
		img.caption ? `      <image:caption>${xmlEscape(img.caption)}</image:caption>` : '',
		`    </image:image>`,
	].filter(Boolean);
	return parts.join('\n');
}

function renderUrl(u: Url): string {
	const alt = (u.alternates ?? [])
		.map(a => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${xmlEscape(a.href)}" />`)
		.join('\n');
	const imgs = (u.images ?? []).map(renderImage).join('\n');
	const parts = [
		`  <url>`,
		`    <loc>${xmlEscape(u.loc)}</loc>`,
		u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>` : '',
		u.changefreq ? `    <changefreq>${u.changefreq}</changefreq>` : '',
		u.priority !== undefined ? `    <priority>${u.priority.toFixed(1)}</priority>` : '',
		alt,
		imgs,
		`  </url>`,
	].filter(Boolean);
	return parts.join('\n');
}

export const GET: RequestHandler = async ({ fetch, setHeaders }) => {
	const urls: Url[] = [];

	// Home
	urls.push({ loc: `${SITE}/`, lastmod: BUILD_LASTMOD, changefreq: 'monthly', priority: 1.0 });

	// Faith hubs (de/en) — Latin route exists but content sparse, skip.
	for (const [de, en] of [
		['/glaube', '/faith'],
		['/glaube/katechese', '/faith/catechesis'],
		['/glaube/katechese/einfuehrung', '/faith/catechesis/einfuehrung'],
		['/glaube/katechese/zweites-gebot', '/faith/catechesis/zweites-gebot'],
		['/glaube/katechese/verstoesse-gegen-den-namen', '/faith/catechesis/verstoesse-gegen-den-namen'],
		['/glaube/katechese/eid-und-schwur', '/faith/catechesis/eid-und-schwur'],
		['/glaube/katechese/ehrfurcht', '/faith/catechesis/ehrfurcht'],
		['/glaube/katechese/drittes-gebot', '/faith/catechesis/drittes-gebot'],
		['/glaube/angelus', '/faith/angelus'],
		['/glaube/rosenkranz', '/faith/rosary'],
	]) {
		urls.push({
			loc: `${SITE}${de}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'monthly',
			priority: 0.7,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${de}` },
				{ hreflang: 'en', href: `${SITE}${en}` },
				{ hreflang: 'x-default', href: `${SITE}${de}` },
			],
		});
		urls.push({
			loc: `${SITE}${en}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'monthly',
			priority: 0.7,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${de}` },
				{ hreflang: 'en', href: `${SITE}${en}` },
				{ hreflang: 'x-default', href: `${SITE}${de}` },
			],
		});
	}

	// Recipe hubs
	for (const [de, en] of [
		['/rezepte', '/recipes'],
		['/rezepte/tips-and-tricks', '/recipes/tips-and-tricks'],
	]) {
		urls.push({
			loc: `${SITE}${de}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'weekly',
			priority: 0.8,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${de}` },
				{ hreflang: 'en', href: `${SITE}${en}` },
				{ hreflang: 'x-default', href: `${SITE}${de}` },
			],
		});
		urls.push({
			loc: `${SITE}${en}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'weekly',
			priority: 0.8,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${de}` },
				{ hreflang: 'en', href: `${SITE}${en}` },
				{ hreflang: 'x-default', href: `${SITE}${de}` },
			],
		});
	}

	// Apologetik index
	for (const [de, en] of [['/glaube/apologetik', '/faith/apologetics']]) {
		urls.push({
			loc: `${SITE}${de}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'monthly',
			priority: 0.7,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${de}` },
				{ hreflang: 'en', href: `${SITE}${en}` },
				{ hreflang: 'x-default', href: `${SITE}${en}` },
			],
		});
		urls.push({
			loc: `${SITE}${en}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'monthly',
			priority: 0.7,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${de}` },
				{ hreflang: 'en', href: `${SITE}${en}` },
				{ hreflang: 'x-default', href: `${SITE}${en}` },
			],
		});
	}

	// Apologetik contra arguments
	for (const arg of ARGUMENTS) {
		const dePath = `/glaube/apologetik/contra/${arg.id}`;
		const enPath = `/faith/apologetics/contra/${arg.id}`;
		urls.push({
			loc: `${SITE}${dePath}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'yearly',
			priority: 0.6,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${dePath}` },
				{ hreflang: 'en', href: `${SITE}${enPath}` },
				{ hreflang: 'x-default', href: `${SITE}${enPath}` },
			],
		});
		urls.push({
			loc: `${SITE}${enPath}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'yearly',
			priority: 0.6,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${dePath}` },
				{ hreflang: 'en', href: `${SITE}${enPath}` },
				{ hreflang: 'x-default', href: `${SITE}${enPath}` },
			],
		});
	}

	// Apologetik pro arguments
	for (const arg of POS_ARGUMENTS) {
		const dePath = `/glaube/apologetik/pro/${arg.id}`;
		const enPath = `/faith/apologetics/pro/${arg.id}`;
		urls.push({
			loc: `${SITE}${dePath}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'yearly',
			priority: 0.6,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${dePath}` },
				{ hreflang: 'en', href: `${SITE}${enPath}` },
				{ hreflang: 'x-default', href: `${SITE}${enPath}` },
			],
		});
		urls.push({
			loc: `${SITE}${enPath}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'yearly',
			priority: 0.6,
			alternates: [
				{ hreflang: 'de', href: `${SITE}${dePath}` },
				{ hreflang: 'en', href: `${SITE}${enPath}` },
				{ hreflang: 'x-default', href: `${SITE}${enPath}` },
			],
		});
	}

	// Prayers — slugs include both de+en variants in one set; emit each as its own URL.
	for (const slug of validPrayerSlugs) {
		urls.push({ loc: `${SITE}/glaube/gebete/${slug}`, lastmod: BUILD_LASTMOD, changefreq: 'yearly', priority: 0.5 });
		urls.push({ loc: `${SITE}/faith/prayers/${slug}`, lastmod: BUILD_LASTMOD, changefreq: 'yearly', priority: 0.5 });
	}

	// Bible — index in each language, then every chapter of every imported book.
	for (const loc of ['/glaube/bibel', '/faith/bible']) {
		urls.push({ loc: `${SITE}${loc}`, lastmod: BUILD_LASTMOD, changefreq: 'monthly', priority: 0.6, alternates: [
			{ hreflang: 'de', href: `${SITE}/glaube/bibel` },
			{ hreflang: 'en', href: `${SITE}/faith/bible` },
			{ hreflang: 'x-default', href: `${SITE}/faith/bible` },
		] });
	}
	for (const slug of availableBooks()) {
		const book = bookSummary(slug);
		if (!book) continue;
		// Chapter 0 is the book's own page: its introduction and prefaces.
		for (let c = 0; c <= book.chapters; c++) {
			const de = `/glaube/bibel/${slug}${c ? `/${c}` : ''}`;
			const en = `/faith/bible/${slug}${c ? `/${c}` : ''}`;
			for (const loc of [de, en]) {
				urls.push({ loc: `${SITE}${loc}`, lastmod: BUILD_LASTMOD, changefreq: 'yearly', priority: 0.5, alternates: [
					{ hreflang: 'de', href: `${SITE}${de}` },
					{ hreflang: 'en', href: `${SITE}${en}` },
					{ hreflang: 'x-default', href: `${SITE}${en}` },
				] });
			}
		}
	}

	// The Fathers' chapter commentaries, one page per (book, chapter, commentator).
	try {
		for (const p of await chapterPages()) {
			const at = p.chapter ? `/${p.chapter}` : '';
			const de = `/glaube/bibel/${p.slug}${at}/kommentar/${p.author}`;
			const en = `/faith/bible/${p.slug}${at}/kommentar/${p.author}`;
			for (const loc of [de, en]) {
				urls.push({ loc: `${SITE}${loc}`, lastmod: BUILD_LASTMOD, changefreq: 'yearly', priority: 0.4, alternates: [
					{ hreflang: 'de', href: `${SITE}${de}` },
					{ hreflang: 'en', href: `${SITE}${en}` },
					{ hreflang: 'x-default', href: `${SITE}${en}` },
				] });
			}
		}
		// The commentators themselves: the index and one life per author.
		const authors = await allAuthors();
		const patres = ['', ...authors.map((a) => `/${a.id}`)];
		for (const tail of patres) {
			const de = `/glaube/bibel/patres${tail}`;
			const en = `/faith/bible/patres${tail}`;
			for (const loc of [de, en]) {
				urls.push({ loc: `${SITE}${loc}`, lastmod: BUILD_LASTMOD, changefreq: 'yearly', priority: tail ? 0.4 : 0.5, alternates: [
					{ hreflang: 'de', href: `${SITE}${de}` },
					{ hreflang: 'en', href: `${SITE}${en}` },
					{ hreflang: 'x-default', href: `${SITE}${en}` },
				] });
			}
		}
	} catch {
		// no commentary collection yet
	}

	// Hikes — static generated manifest. /wanderungen is German, /hikes English,
	// same slug on both sides. The English detail URL is only listed once its
	// translation exists (`hasEnglish`); until then the German page stands alone.
	const hikeAlternates = (de: string, en: string) => [
		{ hreflang: 'de', href: `${SITE}${de}` },
		{ hreflang: 'en', href: `${SITE}${en}` },
		{ hreflang: 'x-default', href: `${SITE}${en}` },
	];
	for (const loc of ['/wanderungen', '/hikes']) {
		urls.push({
			loc: `${SITE}${loc}`,
			lastmod: BUILD_LASTMOD,
			changefreq: 'weekly',
			priority: 0.7,
			alternates: hikeAlternates('/wanderungen', '/hikes'),
		});
	}
	for (const hike of HIKES) {
		if (hike.hidden) continue;
		const slug = encodeURIComponent(hike.slug);
		const de = `/wanderungen/${slug}`;
		const en = `/hikes/${slug}`;
		const lastmod = hike.date || BUILD_LASTMOD;
		const cover = (lang: 'de' | 'en') =>
			hike.cover.src
				? [{ loc: `${SITE}${hike.cover.src}`, title: lang === 'en' ? hike.cover.altEn || hike.cover.alt : hike.cover.alt }]
				: undefined;
		if (hike.hasEnglish) {
			urls.push({ loc: `${SITE}${de}`, lastmod, changefreq: 'yearly', priority: 0.6, alternates: hikeAlternates(de, en), images: cover('de') });
			urls.push({ loc: `${SITE}${en}`, lastmod, changefreq: 'yearly', priority: 0.6, alternates: hikeAlternates(de, en), images: cover('en') });
		} else {
			urls.push({ loc: `${SITE}${de}`, lastmod, changefreq: 'yearly', priority: 0.6, images: cover('de') });
		}
	}

	// Recipes — direct DB read so we get dateModified for <lastmod> and image
	// paths for <image:image>. Tolerate failure so sitemap still ships the
	// static URLs above.
	try {
		await dbConnect();
		const recipes = await Recipe.find(
			{},
			'short_name name dateModified images translations.en.short_name translations.en.name translations.en.translationStatus'
		).lean();
		for (const r of recipes) {
			const lastmod = r.dateModified ? new Date(r.dateModified).toISOString().slice(0, 10) : BUILD_LASTMOD;
			const images: ImageEntry[] = (r.images ?? [])
				.filter((img) => img?.mediapath)
				.map((img) => ({
					loc: `${SITE}/static/rezepte/full/${img.mediapath}`,
					title: r.name,
					caption: img.caption || img.alt,
				}));
			if (r.short_name) {
				urls.push({
					loc: `${SITE}/rezepte/${encodeURIComponent(r.short_name)}`,
					lastmod,
					changefreq: 'monthly',
					priority: 0.7,
					images,
				});
			}
			const enShort = r.translations?.en?.short_name;
			const enName = r.translations?.en?.name;
			const approved = r.translations?.en?.translationStatus === 'approved';
			if (enShort && approved) {
				urls.push({
					loc: `${SITE}/recipes/${encodeURIComponent(enShort)}`,
					lastmod,
					changefreq: 'monthly',
					priority: 0.7,
					images: images.map((img) => ({ ...img, title: enName ?? img.title })),
				});
			}
		}
	} catch (e) {
		console.error('[sitemap] recipe DB query failed:', e);
	}

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(renderUrl).join('\n')}
</urlset>
`;

	setHeaders({
		'Content-Type': 'application/xml; charset=utf-8',
		'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
	});

	return new Response(body);
};
