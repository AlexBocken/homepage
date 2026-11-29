import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { listAttributes } from '$lib/server/memento/repo';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await mementoUser(locals);
	return { attributes: await listAttributes(user) };
};
