import { type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '#lib/server/memento/auth.ts';
import { getSettings } from '#lib/server/memento/repo.ts';
import { sendToUser } from '#lib/server/memento/push.ts';
import { m } from '#lib/js/mementoI18n.ts';

/** Send a test notification to all of my devices (in the research summary language). */
export const POST: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	const t = m[(await getSettings(user)).research.lang];
	return Response.json({ sent: await sendToUser(user, { title: 'Memento', body: t.push_test_body, url: '/memento/upcoming', tag: 'memento-test' }) });
};
