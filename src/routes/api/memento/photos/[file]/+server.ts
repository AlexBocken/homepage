import { error, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { ownsPhoto } from '#lib/server/memento/repo.ts';
import { isPhotoFile, readPhoto } from '#lib/server/memento/photos.ts';

// Stream one of MY photos. The file must be referenced by one of my records;
// anything else — including another user's real file — is a plain 404.
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const user = await mementoUser(locals);
	const file = params.file!;
	if (!isPhotoFile(file) || !(await ownsPhoto(user, file))) throw error(404, 'Not found');
	const bytes = await readPhoto(user, file, url.searchParams.has('thumb'));
	if (!bytes) throw error(404, 'Not found');
	return new Response(new Uint8Array(bytes), {
		headers: {
			'Content-Type': 'image/webp',
			// Filenames are immutable UUIDs, so the browser may keep them — but
			// only the browser (private), never a shared cache.
			'Cache-Control': 'private, max-age=31536000, immutable'
		}
	});
};
