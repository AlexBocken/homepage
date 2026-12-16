import type { PageServerLoad } from './$types';
import { catalogParams, catalogQueryFromParams } from '#lib/fitness/exerciseCatalog.ts';
import { catalogFilters, searchCatalog, withIcons } from '#lib/server/exerciseCatalog.ts';
import { detectFitnessLang } from '#lib/js/fitnessI18n.ts';

// The first result set is built here from the URL, so a reader with no script
// gets exactly the filtered list the address bar asks for. With script the page
// refetches from /api/fitness/exercises/catalog as the filters change.
// As many rows as a tall screen shows before anyone scrolls.
const IN_VIEW = 20;

export const load: PageServerLoad = async ({ url }) => {
	const lang = detectFitnessLang(url.pathname);
	const query = catalogQueryFromParams(url.searchParams);
	return {
		results: withIcons(searchCatalog(query, lang), IN_VIEW),
		// What these are the results of: the page's filters may have moved on by the time they arrive
		resultsFor: catalogParams(query, lang).toString(),
		filterOptions: catalogFilters()
	};
};
