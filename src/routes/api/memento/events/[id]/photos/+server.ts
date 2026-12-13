import { error, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { addEventPhoto, getEvent } from '#lib/server/memento/repo.ts';
import { deletePhotoFiles, storePhoto } from '#lib/server/memento/photos.ts';

// Upload a photo to one of my events (multipart, field `image`).
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	await getEvent(user, params.id!); // 404 before touching the disk
	const form = await request.formData().catch(() => null);
	const image = form?.get('image');
	if (!(image instanceof File)) throw error(400, 'No image provided');
	const file = await storePhoto(user, image);
	try {
		return Response.json(await addEventPhoto(user, params.id!, file), { status: 201 });
	} catch (e) {
		await deletePhotoFiles(user, [file]);
		throw e;
	}
};
