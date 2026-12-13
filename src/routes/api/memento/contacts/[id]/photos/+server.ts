import { error, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { addPhoto, getContact } from '#lib/server/memento/repo.ts';
import { deletePhotoFiles, fetchLinkedinPhoto, storePhoto } from '#lib/server/memento/photos.ts';

// Add a photo to one of my contacts: an upload (multipart, field `image`), or
// JSON { url } for a LinkedIn profile photo the bookmarklet found.
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	await getContact(user, params.id!); // 404 before touching the disk
	let image: unknown;
	if ((request.headers.get('content-type') ?? '').startsWith('application/json')) {
		const { url } = await jsonBody(request);
		image = await fetchLinkedinPhoto(typeof url === 'string' ? url : '');
	} else {
		const form = await request.formData().catch(() => null);
		image = form?.get('image');
	}
	if (!(image instanceof File)) throw error(400, 'No image provided');
	const file = await storePhoto(user, image);
	try {
		return Response.json(await addPhoto(user, params.id!, file), { status: 201 });
	} catch (e) {
		await deletePhotoFiles(user, [file]);
		throw e;
	}
};
