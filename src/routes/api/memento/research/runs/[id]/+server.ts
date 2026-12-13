import { type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getResearchRun } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return Response.json(await getResearchRun(user, params.id!), { headers: { 'Cache-Control': 'private, no-store' } });
};
