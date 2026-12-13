import type { RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getIndex } from '#lib/server/memento/repo.ts';
import { contactsToVCards } from '#lib/memento/vcard.ts';

// All my contacts as one vCard file (placeholders left out).
export const GET: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	const idx = await getIndex(user);
	const body = contactsToVCards(idx.contacts.filter((c) => !c.stub), idx.companies);
	return new Response(body, {
		headers: {
			'Content-Type': 'text/vcard; charset=utf-8',
			'Content-Disposition': `attachment; filename="memento-${new Date().toISOString().slice(0, 10)}.vcf"`,
			'Cache-Control': 'private, no-store'
		}
	});
};
