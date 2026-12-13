import type { PageServerLoad } from './$types';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getIndex } from '#lib/server/memento/repo.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await mementoUser(locals);
	const index = await getIndex(user);
	return { contacts: index.contacts, companies: index.companies, settings: index.settings!, followUps: index.followUps ?? [], news: index.news ?? [] };
};
