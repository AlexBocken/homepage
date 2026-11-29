import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { getCompanyPage, listCompanies } from '$lib/server/memento/repo';

export const load: PageServerLoad = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	const [page, companies] = await Promise.all([getCompanyPage(user, params.id), listCompanies(user)]);
	return { ...page, companies };
};
