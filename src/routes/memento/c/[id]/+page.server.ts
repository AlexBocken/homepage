import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { getContactPage } from '$lib/server/memento/repo';

export const load: PageServerLoad = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return await getContactPage(user, params.id);
};
