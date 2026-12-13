/**
 * Dev-only login bypass: act as a given user without going through Authentik.
 *
 *   DEV_AUTH_AS=alexander                 # in .env, then restart `pnpm dev`
 *   DEV_AUTH_GROUPS=memento_users,…       # optional; default: every known group
 *
 * Two locks keep it out of production: SvelteKit's `dev` flag (false in every
 * build, so `pnpm build`/preview/deploy never run it) AND the env variable,
 * which nothing sets by default. The e2e suite runs `vite dev`, which reads
 * .env too, so playwright.config.ts starts its server with DEV_AUTH_AS empty.
 *
 * It replaces `locals.auth()` after Auth.js has installed it, so every gate,
 * load and API that asks for the session sees the same fake user. A real login still wins:
 * if a session cookie decodes, that session is used.
 */
import type { Handle } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import * as env from '$app/env/private';
import { GROUPS } from '#lib/server/groups.ts';

type AuthFn = App.Locals['auth'];
type FakeSession = NonNullable<Awaited<ReturnType<AuthFn>>>;

const nickname = dev ? (env.DEV_AUTH_AS ?? '').trim() : '';

function fakeSession(): FakeSession {
	const groups = (env.DEV_AUTH_GROUPS ?? '').trim()
		? env.DEV_AUTH_GROUPS!.split(',').map((g) => g.trim()).filter(Boolean)
		: Object.keys(GROUPS);
	return {
		user: { name: nickname, nickname, email: `${nickname}@localhost`, image: null, groups },
		expires: new Date(Date.now() + 24 * 3600 * 1000).toISOString()
	} as FakeSession;
}

if (nickname) {
	console.warn(`\n⚠  DEV_AUTH_AS is set: every request without a login acts as "${nickname}" (dev server only).\n`);
}

export const devAuth: Handle = async ({ event, resolve }) => {
	if (!dev || !nickname) return resolve(event);
	const real = event.locals.auth;
	const fake = fakeSession();
	event.locals.auth = (async () => (await real()) ?? fake) as AuthFn;
	return resolve(event);
};
