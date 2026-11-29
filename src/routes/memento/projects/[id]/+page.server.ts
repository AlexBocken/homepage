import type { PageServerLoad } from './$types';
import { mementoUser } from '$lib/server/memento/auth';
import { getProjectPage, listProjects } from '$lib/server/memento/repo';
import { tagUsage } from '$lib/memento/types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	const [page, projects] = await Promise.all([getProjectPage(user, params.id), listProjects(user)]);
	const usage = tagUsage(projects.map((p) => p.topics));
	return { ...page, topics: usage.tags, topicCounts: usage.counts };
};
