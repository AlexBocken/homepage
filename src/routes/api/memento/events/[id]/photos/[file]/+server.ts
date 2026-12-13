import { json, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { deleteEventPhoto } from '#lib/server/memento/repo.ts';

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return json(await deleteEventPhoto(user, params.id!, params.file!));
};
