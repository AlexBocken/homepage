import { type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { listResearchRuns } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return Response.json(await listResearchRuns(user), { headers: { 'Cache-Control': 'private, no-store' } });
};
