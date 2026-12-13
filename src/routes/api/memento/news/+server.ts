import { type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { listNews } from '#lib/server/memento/repo.ts';

// News from client research: ?companyId= or ?contactId=, else everything recent.
export const GET: RequestHandler = async ({ locals, url }) => {
	const user = await mementoUser(locals);
	const news = await listNews(user, {
		companyId: url.searchParams.get('companyId') ?? undefined,
		contactId: url.searchParams.get('contactId') ?? undefined
	});
	return Response.json(news, { headers: { 'Cache-Control': 'private, no-store' } });
};
