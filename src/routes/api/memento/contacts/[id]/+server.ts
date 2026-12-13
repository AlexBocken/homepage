import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { deleteContact, getContact, updateContact } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return Response.json(await getContact(user, params.id!), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await updateContact(user, params.id!, await jsonBody(request)));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	await deleteContact(user, params.id!);
	return new Response(null, { status: 204 });
};
