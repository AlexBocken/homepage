import type { PageServerLoad } from './$types';
import { glossary } from '#lib/server/ccc.ts';
import type { CccLang } from '#lib/faith/cccTypes.ts';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { lang } = await parent();
	return { catechism: params.catechism, terms: glossary(lang as CccLang) };
};
