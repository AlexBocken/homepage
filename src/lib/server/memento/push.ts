/**
 * Web push for Memento: one subscription per device, per user. Needs
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT in the environment
 * (generate once: `pnpm exec web-push generate-vapid-keys`); without them
 * push is simply off.
 */
import { error } from '@sveltejs/kit';
import { VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '$app/env/private';
import * as webpush from 'web-push';
import { dbConnect } from '#utils/db.ts';
import { MementoPushSubscription } from '#models/MementoPushSubscription.ts';

export interface PushPayload {
	title: string;
	body: string;
	/** Opened when the notification is tapped. */
	url: string;
	/** Same tag replaces the previous notification instead of stacking. */
	tag?: string;
}

let configured: boolean | null = null;
export function pushPublicKey(): string | null {
	if (configured === null) {
		configured = !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
		if (configured) webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:admin@bocken.org', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
	}
	return configured ? VAPID_PUBLIC_KEY : null;
}

const b64url = /^[A-Za-z0-9_-]+={0,2}$/;

export async function saveSubscription(user: string, raw: unknown, label: unknown): Promise<void> {
	const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
	const endpoint = typeof s?.endpoint === 'string' ? s.endpoint : '';
	const p256dh = typeof s?.keys?.p256dh === 'string' ? s.keys.p256dh : '';
	const auth = typeof s?.keys?.auth === 'string' ? s.keys.auth : '';
	let ok = false;
	try {
		ok = new URL(endpoint).protocol === 'https:';
	} catch {
		ok = false;
	}
	if (!ok || !b64url.test(p256dh) || !b64url.test(auth) || p256dh.length > 200 || auth.length > 100) throw error(400, 'Bad subscription');
	await dbConnect();
	// An endpoint belongs to one browser; if it moved to another user, it's theirs now.
	await MementoPushSubscription.findOneAndUpdate(
		{ endpoint },
		{ $set: { createdBy: user, keys: { p256dh, auth }, label: typeof label === 'string' ? label.slice(0, 200) : '' } },
		{ upsert: true }
	);
}

export async function removeSubscription(user: string, endpoint: unknown): Promise<void> {
	if (typeof endpoint !== 'string') throw error(400, 'Bad endpoint');
	await dbConnect();
	await MementoPushSubscription.deleteOne({ createdBy: user, endpoint });
}

/** Send to every device of the user; drops subscriptions the push service says are gone. */
export async function sendToUser(user: string, payload: PushPayload): Promise<number> {
	if (!pushPublicKey()) return 0;
	await dbConnect();
	const subs = await MementoPushSubscription.find({ createdBy: user }).lean();
	let sent = 0;
	for (const s of subs) {
		try {
			await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 12 * 3600, urgency: 'normal', topic: payload.tag });
			sent++;
		} catch (e) {
			const code = (e as { statusCode?: number }).statusCode;
			if (code === 404 || code === 410) await MementoPushSubscription.deleteOne({ _id: s._id });
			else console.error('[push] send failed', code, e instanceof Error ? e.message : e);
		}
	}
	return sent;
}
