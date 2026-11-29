// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const envMock = { DEV_AUTH_AS: 'alexander', DEV_AUTH_GROUPS: '' } as Record<string, string>;
let devFlag = true;
vi.mock('$app/environment', () => ({ get dev() { return devFlag; }, browser: false, building: false }));
vi.mock('$env/dynamic/private', () => ({ env: envMock }));

async function load() {
	vi.resetModules();
	return (await import('$lib/server/devAuth')).devAuth;
}
function event(real: unknown) {
	return { locals: { auth: async () => real } } as never;
}
const resolve = async (e: { locals: { auth: () => Promise<unknown> } }) => new Response(JSON.stringify(await e.locals.auth()));

describe('devAuth', () => {
	beforeEach(() => {
		devFlag = true;
		envMock.DEV_AUTH_AS = 'alexander';
		envMock.DEV_AUTH_GROUPS = '';
	});

	it('acts as the configured user with every group when nobody is logged in', async () => {
		const handle = await load();
		const s = await (await handle({ event: event(null), resolve: resolve as never })).json();
		expect(s.user.nickname).toBe('alexander');
		expect(s.user.groups).toEqual(expect.arrayContaining(['memento_users', 'task_users']));
	});

	it('lets a real login win', async () => {
		const handle = await load();
		const s = await (await handle({ event: event({ user: { nickname: 'anna' } }), resolve: resolve as never })).json();
		expect(s.user.nickname).toBe('anna');
	});

	it('takes a group list', async () => {
		envMock.DEV_AUTH_GROUPS = 'memento_users, task_users';
		const handle = await load();
		const s = await (await handle({ event: event(null), resolve: resolve as never })).json();
		expect(s.user.groups).toEqual(['memento_users', 'task_users']);
	});

	it('does nothing outside the dev server, or without the variable', async () => {
		devFlag = false;
		let handle = await load();
		expect(await (await handle({ event: event(null), resolve: resolve as never })).json()).toBeNull();
		devFlag = true;
		envMock.DEV_AUTH_AS = '';
		handle = await load();
		expect(await (await handle({ event: event(null), resolve: resolve as never })).json()).toBeNull();
	});
});
