import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { createFollowUp, listFollowUps } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return Response.json(await listFollowUps(user), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await createFollowUp(user, await jsonBody(request)), { status: 201 });
};
