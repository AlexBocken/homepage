import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { getSettings, updateSettings } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return Response.json(await getSettings(user), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const PUT: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await updateSettings(user, await jsonBody(request)));
};
