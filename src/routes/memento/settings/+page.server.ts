import type { PageServerLoad } from './$types';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { contactKeys, getIndex, getSettings, listAttributes, listResearchRuns } from '#lib/server/memento/repo.ts';
import { watchedCompanies } from '#lib/server/memento/research/run.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await mementoUser(locals);
	const [attributes, settings, existing, runs, idx] = await Promise.all([
		listAttributes(user),
		getSettings(user),
		contactKeys(user),
		listResearchRuns(user),
		getIndex(user)
	]);
	const watched = watchedCompanies(idx).map((c) => ({ _id: c._id, name: c.name }));
	return { attributes, settings, existing, runs, watched };
};
