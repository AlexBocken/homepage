import { json, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '$lib/server/memento/auth';
import { createEvent } from '$lib/server/memento/repo';

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return json(await createEvent(user, await jsonBody(request)), { status: 201 });
};
