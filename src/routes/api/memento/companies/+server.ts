import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { createCompany, listCompanies } from '#lib/server/memento/repo.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return Response.json(await listCompanies(user), { headers: { 'Cache-Control': 'private, no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await createCompany(user, await jsonBody(request)), { status: 201 });
};
