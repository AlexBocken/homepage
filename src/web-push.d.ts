// web-push ships no types; the part Memento's notifications use.
declare module 'web-push' {
	export interface PushSubscription {
		endpoint: string;
		keys: { p256dh: string; auth: string };
	}
	export class WebPushError extends Error {
		statusCode: number;
		body: string;
	}
	export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
	export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
	export function sendNotification(
		subscription: PushSubscription,
		payload?: string,
		options?: { TTL?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high'; topic?: string }
	): Promise<{ statusCode: number }>;
}
