import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { deleteFollowUp, setFollowUpDone, updateFollowUp } from '#lib/server/memento/repo.ts';

export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await updateFollowUp(user, params.id!, await jsonBody(request)));
};

/** Tick off / reopen: { done, note?, logEvent? }. */
export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await setFollowUpDone(user, params.id!, await jsonBody(request)));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	await deleteFollowUp(user, params.id!);
	return new Response(null, { status: 204 });
};
