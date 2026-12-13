import type { PageServerLoad } from './$types';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getCompanyPage, listCompanies } from '#lib/server/memento/repo.ts';
import { healParam } from '#lib/server/memento/prettyUrl.ts';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = await mementoUser(locals);
	const id = await healParam('company', user, params.id, url);
	const [page, companies] = await Promise.all([getCompanyPage(user, id), listCompanies(user)]);
	return { ...page, companies };
};
