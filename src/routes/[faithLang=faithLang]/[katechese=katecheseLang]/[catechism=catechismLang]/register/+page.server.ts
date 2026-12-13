import type { PageServerLoad } from './$types';
import { register } from '#lib/server/ccc.ts';
import type { CccLang } from '#lib/faith/cccTypes.ts';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { lang } = await parent();
	return { catechism: params.catechism, entries: (await register(lang as CccLang)) ?? [] };
};
