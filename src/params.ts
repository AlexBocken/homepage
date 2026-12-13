import { defineParams } from '@sveltejs/kit/params';
import { SLUGS, slugMatcher, type SlugSet } from '#lib/js/slugs.ts';
import { isCouncilAbbr } from '#lib/faith/councilTypes.ts';
import { isMagisteriumSlug } from '#lib/faith/magisterium.ts';

/**
 * SvelteKit 3 matchers return the parsed param, or `undefined` for no match —
 * a bare `false` would count as a match whose value is `false`. Every matcher
 * here is a yes/no test that keeps the param as the string it was, so each
 * predicate is wrapped to hand back the param itself.
 */
const accept =
	(test: (param: string) => boolean) =>
	(param: string): string | undefined =>
		test(param) ? param : undefined;

/** A param that must be one of a slug set's values (see `#lib/js/slugs.ts`). */
const slug = (set: SlugSet) => accept(slugMatcher(set));

const inRange = (param: string, min: number, max: number) => {
	if (!/^\d{2}$/.test(param)) return false;
	const n = Number(param);
	return n >= min && n <= max;
};

export const HTTP_ERROR_STATUSES = ['401', '403', '404', '500', '502', '503', '504'] as const;
const HTTP_ERROR_SET = new Set<string>(HTTP_ERROR_STATUSES);

export const params = defineParams({
	apologetikSlug: slug(SLUGS.apologetik),
	/** The Bible under /glaube, /faith and /fides: bibel · bible · biblia. */
	bibleLang: slug(SLUGS.bible),
	calendarDay: accept((param) => inRange(param, 1, 31)),
	calendarLang: slug(SLUGS.calendar),
	calendarMonth: accept((param) => inRange(param, 1, 12)),
	// Accepts the new Latin slugs (`vetus` / `novus`) plus the legacy year slugs
	// so old bookmarks land on a load handler that 307s them to the new shape.
	calendarRite: accept((param) => param === 'vetus' || param === 'novus' || param === '1962' || param === '1969'),
	calendarYear: accept((param) => /^\d{4}$/.test(param)),
	/** The Code of Canon Law: kirchenrecht · canon-law · ius-canonicum. */
	canonLang: slug(SLUGS.canon),
	/** A canon, or a short run of them: `1055`, `916-917`. */
	canonRef: accept((param) => /^\d{1,4}(?:-\d{1,4})?$/.test(param)),
	/**
	 * The Catechism under /glaube/katechese, /faith/katechese and /fides/katechese,
	 * by the abbreviation each language cites it with: KKK (Katechismus der
	 * Katholischen Kirche), CCC (Catechism of the Catholic Church), CCE
	 * (Catechismus Catholicae Ecclesiae).
	 */
	catechismLang: slug(SLUGS.catechism),
	/**
	 * Where the Catechism used to live: /glaube/katechismus, /faith/catechism,
	 * /fides/catechismus. It now stands under the catechesis section, cited by its
	 * abbreviation, and these addresses redirect there.
	 */
	catechismLegacy: slug(SLUGS.catechismLegacy),
	/**
	 * What may stand after /glaube/katechese/kkk/: a citation — `2095`, `1322-1327` —
	 * or a section id as the importer spells it, `p2s2c1a3`. A citation is answered
	 * with a redirect into the section that holds it, so the short form is what a
	 * link elsewhere on the site carries and the long form is what the reader shows.
	 */
	cccRef: accept(
		(param) =>
			/^\d{1,4}(?:-\d{1,4})?$/.test(param) ||
			/^(?:fidei-depositum|prologus|p\d+)(?:s\d+)?(?:c\d+)?(?:a\d+)?(?:p\d+)?$/.test(param)
	),
	cospendRoot: slug(SLUGS.cospend),
	/** One of the council's sixteen documents, by the abbreviation it is cited by. */
	councilAbbr: accept(isCouncilAbbr),
	/** The council under /glaube, /faith and /fides: konzil · council · concilium. */
	councilLang: slug(SLUGS.council),
	faithLang: slug(SLUGS.faith),
	fitnessActive: slug(SLUGS.fitnessActive),
	// Activity board slug in segment URLs (…/segments/<activity>/best/<N>k). Matching
	// only the known activities keeps this dynamic segment from colliding with the
	// sibling [id] segment-detail route.
	fitnessActivity: accept((param) => param === 'running' || param === 'cycling'),
	fitnessCheckIn: slug(SLUGS.fitnessCheckIn),
	fitnessDate: accept((param) => /^\d{4}-\d{2}-\d{2}$/.test(param)),
	fitnessExercises: slug(SLUGS.fitnessExercises),
	fitnessHistory: slug(SLUGS.fitnessHistory),
	fitnessMonth: accept((param) => /^\d{4}-\d{2}$/.test(param)),
	fitnessNutrition: slug(SLUGS.fitnessNutrition),
	fitnessSegments: slug(SLUGS.fitnessSegments),
	fitnessStats: slug(SLUGS.fitnessStats),
	fitnessWorkout: slug(SLUGS.fitnessWorkout),
	/** `/hikes/…` is English, `/wanderungen/…` German — one route tree, the
	 * language carried by the first segment (see `#lib/js/hikesI18n.ts`). */
	hikesLang: slug(SLUGS.hikes),
	httpStatus: accept((param) => HTTP_ERROR_SET.has(param)),
	/** The catechesis section: katechese · catechesis (Latin uses the same word). */
	katecheseLang: slug(SLUGS.katechese),
	/**
	 * The papal and curial documents under /glaube, /faith and /fides. German has
	 * no one word for an encyclical, a constitution and a CDF instruction at once
	 * except "Lehrschreiben"; English and Latin share "magisterium".
	 */
	magisteriumLang: slug(SLUGS.magisterium),
	/** One of the documents in the index, by its incipit as an address. */
	magisteriumSlug: accept(isMagisteriumSlug),
	mindfulnessLang: slug(SLUGS.mindfulness),
	prayersLang: slug(SLUGS.prayers),
	recipeLang: slug(SLUGS.recipes),
	registerLang: slug(SLUGS.register),
	rosaryLang: slug(SLUGS.rosary),
	settingsLang: slug(SLUGS.settings)
});
