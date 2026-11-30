import { json, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '$lib/server/memento/auth';
import { getSettings } from '$lib/server/memento/repo';
import { sendToUser } from '$lib/server/memento/push';
import { m } from '$lib/js/mementoI18n';

/** Send a test notification to all of my devices (in the research summary language). */
export const POST: RequestHandler = async ({ locals }) => {
	const user = await mementoUser(locals);
	const t = m[(await getSettings(user)).research.lang];
	return json({ sent: await sendToUser(user, { title: 'Memento', body: t.push_test_body, url: '/memento/upcoming', tag: 'memento-test' }) });
};
