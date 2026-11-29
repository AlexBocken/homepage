import { error, json, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '$lib/server/memento/auth';
import { clearCompanyMedia } from '$lib/server/memento/repo';
import { COMPANY_MEDIA, type CompanyMediaSlot } from '$lib/memento/types';

// Remove a company picture.
export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	if (!(COMPANY_MEDIA as readonly string[]).includes(params.slot!)) throw error(404, 'Not found');
	return json(await clearCompanyMedia(user, params.id!, params.slot as CompanyMediaSlot));
};
