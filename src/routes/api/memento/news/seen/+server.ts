import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { markNewsSeen } from '#lib/server/memento/repo.ts';

/** { ids: [...] } — mark these new items as seen. */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return Response.json({ updated: await markNewsSeen(user, (await jsonBody(request)).ids) });
};
