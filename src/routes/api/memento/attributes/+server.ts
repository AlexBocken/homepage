import { json, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '$lib/server/memento/auth';
import { createAttribute, listAttributes } from '$lib/server/memento/repo';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return json(await listAttributes(user), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return json(await createAttribute(user, await jsonBody(request)), { status: 201 });
};
