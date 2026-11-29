import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { contactLites, listAttributes, listCompanies, listProjects, listTags } from '$lib/server/memento/repo';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await mementoUser(locals);
	const [companies, projects, attributes, contactNames, tagList] = await Promise.all([
		listCompanies(user),
		listProjects(user),
		listAttributes(user),
		contactLites(user),
		listTags(user)
	]);
	return { companies, projects, attributes, contactNames, ...tagList };
};
