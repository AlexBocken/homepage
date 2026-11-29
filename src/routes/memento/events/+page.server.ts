import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { getIndex } from '$lib/server/memento/repo';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await mementoUser(locals);
	return { index: await getIndex(user) };
};
