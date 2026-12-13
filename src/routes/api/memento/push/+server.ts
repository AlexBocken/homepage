import { type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { pushPublicKey, removeSubscription, saveSubscription } from '#lib/server/memento/push.ts';

/** The VAPID public key a device subscribes with (null: push isn't set up on this server). */
export const GET: RequestHandler = async ({ locals }) => {
	await mementoUser(locals);
	return Response.json({ publicKey: pushPublicKey() });
};

/** { subscription, label } — this device wants notifications. */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	const body = await jsonBody(request);
	await saveSubscription(user, body.subscription, body.label);
	return new Response(null, { status: 204 });
};

/** { endpoint } — this device no longer does. */
export const DELETE: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	await removeSubscription(user, (await jsonBody(request)).endpoint);
	return new Response(null, { status: 204 });
};
