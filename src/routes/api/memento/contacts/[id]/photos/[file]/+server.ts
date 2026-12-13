import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { deletePhoto, updatePhoto } from '#lib/server/memento/repo.ts';

// Set primary / caption.
export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	const body = await jsonBody(request);
	return Response.json(await updatePhoto(user, params.id!, params.file!, body));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return Response.json(await deletePhoto(user, params.id!, params.file!));
};
