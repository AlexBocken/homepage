import { type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getIndex } from '#lib/server/memento/repo.ts';

// The requesting user's whole Memento for client-side search. Private: never
// cacheable by a shared cache, and varies on the session cookie.
export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	return Response.json(await getIndex(user), { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
};
