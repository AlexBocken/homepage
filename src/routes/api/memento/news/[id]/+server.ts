import { json, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '$lib/server/memento/auth';
import { setNewsStatus } from '$lib/server/memento/repo';

/** { status: 'new' | 'seen' | 'dismissed' | 'pinned' } */
export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return json(await setNewsStatus(user, params.id!, (await jsonBody(request)).status));
};
