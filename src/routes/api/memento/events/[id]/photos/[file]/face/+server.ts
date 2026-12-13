import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { faceFromEventPhoto } from '#lib/server/memento/repo.ts';

// Crop a face out of an event photo onto a contact:
// { contactId, box: { x, y, w, h } (fractions 0–1), primary }.
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	return Response.json(await faceFromEventPhoto(user, params.id!, params.file!, await jsonBody(request)), { status: 201 });
};
