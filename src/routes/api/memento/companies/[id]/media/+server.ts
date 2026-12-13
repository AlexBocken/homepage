import { error, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getCompany, setCompanyMedia } from '#lib/server/memento/repo.ts';
import { deletePhotoFiles, storeIcon, storePhoto } from '#lib/server/memento/photos.ts';
import { COMPANY_MEDIA, type CompanyMediaSlot } from '#lib/memento/types.ts';

// Upload a company picture (multipart: `image` file, `slot` = image | icon | iconDark).
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	await getCompany(user, params.id!); // 404 before touching the disk
	const form = await request.formData().catch(() => null);
	const image = form?.get('image');
	const slot = String(form?.get('slot') ?? '');
	if (!(COMPANY_MEDIA as readonly string[]).includes(slot)) throw error(400, 'Unknown slot');
	if (!(image instanceof File)) throw error(400, 'No image provided');
	const file = slot === 'image' ? await storePhoto(user, image) : await storeIcon(user, image);
	try {
		return Response.json(await setCompanyMedia(user, params.id!, slot as CompanyMediaSlot, file), { status: 201 });
	} catch (e) {
		await deletePhotoFiles(user, [file]);
		throw e;
	}
};
