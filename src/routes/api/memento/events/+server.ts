import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { createEvent } from '#lib/server/memento/repo.ts';

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await createEvent(user, await jsonBody(request)), { status: 201 });
};
