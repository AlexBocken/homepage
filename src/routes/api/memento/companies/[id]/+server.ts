import { json, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '$lib/server/memento/auth';
import { deleteCompany, getCompany, updateCompany } from '$lib/server/memento/repo';

export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return json(await getCompany(user, params.id!), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return json(await updateCompany(user, params.id!, await jsonBody(request)));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	await deleteCompany(user, params.id!);
	return new Response(null, { status: 204 });
};
