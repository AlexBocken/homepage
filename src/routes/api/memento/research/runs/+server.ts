import { json, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '$lib/server/memento/auth';
import { listResearchRuns } from '$lib/server/memento/repo';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return json(await listResearchRuns(user), { headers: { 'Cache-Control': 'private, no-store' } });
};
