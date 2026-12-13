import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { deleteAttribute, updateAttribute } from '#lib/server/memento/repo.ts';

export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await updateAttribute(user, params.id!, await jsonBody(request)));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	await deleteAttribute(user, params.id!);
	return new Response(null, { status: 204 });
};
