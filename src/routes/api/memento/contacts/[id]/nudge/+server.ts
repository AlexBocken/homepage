import { error, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { logCheckIn, snoozeContact } from '#lib/server/memento/repo.ts';

// Reconnect actions: { action: 'snooze', days } or { action: 'logged', title }.
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	const body = await jsonBody(request);
	if (body.action === 'snooze') return Response.json(await snoozeContact(user, params.id!, body.days));
	if (body.action === 'logged') return Response.json(await logCheckIn(user, params.id!, body.title), { status: 201 });
	throw error(400, 'Unknown action');
};
