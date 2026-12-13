import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { deleteCompany, getCompany, setCompanyNewsWatch, updateCompany } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return Response.json(await getCompany(user, params.id!), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await updateCompany(user, params.id!, await jsonBody(request)));
};

/** { newsWatch: 'auto' | 'on' | 'off' } */
export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await setCompanyNewsWatch(user, params.id!, (await jsonBody(request)).newsWatch));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	await deleteCompany(user, params.id!);
	return new Response(null, { status: 204 });
};
