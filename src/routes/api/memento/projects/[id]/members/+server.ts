import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { setProjectMembers } from '#lib/server/memento/repo.ts';

// Replace who is on one of my projects: [{ contactId, role, side }].
export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await setProjectMembers(user, params.id!, await jsonBody(request)));
};
