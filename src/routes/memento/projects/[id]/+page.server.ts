import type { PageServerLoad } from './$types';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getProjectPage, listProjects } from '#lib/server/memento/repo.ts';
import { healParam } from '#lib/server/memento/prettyUrl.ts';
import { tagUsage } from '#lib/memento/types.ts';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = await mementoUser(locals);
	const id = await healParam('project', user, params.id, url);
	const [page, projects] = await Promise.all([getProjectPage(user, id), listProjects(user)]);
	const usage = tagUsage(projects.map((p) => p.topics));
	return { ...page, topics: usage.tags, topicCounts: usage.counts };
};
