import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { contactKeys, getSettings, listAttributes } from '$lib/server/memento/repo';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await mementoUser(locals);
	const [attributes, settings, existing] = await Promise.all([listAttributes(user), getSettings(user), contactKeys(user)]);
	return { attributes, settings, existing };
};
