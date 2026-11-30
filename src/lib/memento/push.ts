/**
 * This device's push subscription for Memento notifications (browser only).
 * Uses the site's service worker; without one (e.g. in dev) push is unavailable.
 */
import { api } from './api';

export type PushState = 'unsupported' | 'not-configured' | 'denied' | 'off' | 'on';

const key = (b64url: string) => {
	const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4));
	return Uint8Array.from(s, (ch) => ch.charCodeAt(0));
};

async function registration(): Promise<ServiceWorkerRegistration | null> {
	if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return null;
	return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function pushState(): Promise<{ state: PushState; publicKey: string | null }> {
	const reg = await registration();
	if (!reg) return { state: 'unsupported', publicKey: null };
	const { publicKey } = await api<{ publicKey: string | null }>('/push');
	if (!publicKey) return { state: 'not-configured', publicKey };
	if (Notification.permission === 'denied') return { state: 'denied', publicKey };
	return { state: (await reg.pushManager.getSubscription()) ? 'on' : 'off', publicKey };
}

const deviceLabel = () => {
	const ua = navigator.userAgent;
	const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
	const br = /Firefox\//.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
	return [br, os].filter(Boolean).join(' on ');
};

export async function enablePush(publicKey: string): Promise<PushState> {
	const reg = await registration();
	if (!reg) return 'unsupported';
	if ((await Notification.requestPermission()) !== 'granted') return 'denied';
	const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(publicKey) }));
	await api('/push', 'POST', { subscription: sub.toJSON(), label: deviceLabel() });
	return 'on';
}

export async function disablePush(): Promise<PushState> {
	const reg = await registration();
	const sub = await reg?.pushManager.getSubscription();
	if (sub) {
		await api('/push', 'DELETE', { endpoint: sub.endpoint }).catch(() => {});
		await sub.unsubscribe();
	}
	return 'off';
}
