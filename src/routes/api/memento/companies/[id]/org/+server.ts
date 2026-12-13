import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { setOrgLine } from '#lib/server/memento/repo.ts';

// Set one person's reporting line at this company:
// { contactId, reportsTo | reportsToName, dottedTo, level }.
export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await setOrgLine(user, params.id!, await jsonBody(request)));
};
