import type { RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '$lib/server/memento/auth';
import { getContact, listCompanies } from '$lib/server/memento/repo';
import { contactsToVCards } from '$lib/memento/vcard';
import { contactName } from '$lib/memento/types';

// One contact as a .vcf, e.g. to add to the phone's address book.
export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	const [c, companies] = await Promise.all([getContact(user, params.id!), listCompanies(user)]);
	const file = (contactName(c) || 'contact').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'contact';
	return new Response(contactsToVCards([c], companies), {
		headers: {
			'Content-Type': 'text/vcard; charset=utf-8',
			'Content-Disposition': `attachment; filename="${encodeURIComponent(file)}.vcf"`,
			'Cache-Control': 'private, no-store'
		}
	});
};
