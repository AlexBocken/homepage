import type { RequestEvent } from '@sveltejs/kit';
import { requireGroup } from '#lib/server/middleware/auth.ts';

export const MEMENTO_GROUP = 'memento_users';

/**
 * The nickname every Memento query is scoped to. Re-checks the group (the hook
 * gate already did) so an endpoint stays safe if the gate is ever re-scoped.
 */
export async function mementoUser(locals: RequestEvent['locals']): Promise<string> {
	return (await requireGroup(locals, MEMENTO_GROUP)).nickname;
}

/** Parse a JSON body, 400 on garbage. */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
	try {
		const body = await request.json();
		return body && typeof body === 'object' ? body : {};
	} catch {
		return {};
	}
}
