import type { PageServerLoad } from './$types';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getContactPage } from '#lib/server/memento/repo.ts';
import { healParam } from '#lib/server/memento/prettyUrl.ts';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = await mementoUser(locals);
	const id = await healParam('contact', user, params.id, url);
	return await getContactPage(user, id);
};
