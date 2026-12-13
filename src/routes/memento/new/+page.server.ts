import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { contactLites, findContactByLinkedin, listAttributes, listCompanies, listProjects, listTags } from '#lib/server/memento/repo.ts';
import { parseQuickAdd } from '#lib/memento/quickadd.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = await mementoUser(locals);
	// Quick add (pasted/scanned link, share target, bookmarklet): someone already
	// in Memento with that LinkedIn profile opens instead of a duplicate.
	const quick = parseQuickAdd(url.searchParams);
	if (quick?.linkedinUrl) {
		const existing = await findContactByLinkedin(user, quick.linkedinUrl);
		if (existing) redirect(303, `/memento/c/${existing}?already=1`);
	}
	const [companies, projects, attributes, contactNames, tagList] = await Promise.all([
		listCompanies(user),
		listProjects(user),
		listAttributes(user),
		contactLites(user),
		listTags(user)
	]);
	return { companies, projects, attributes, contactNames, ...tagList, quick };
};
