import { requireGroup } from '#lib/server/middleware/auth.ts';
import { createApiTokenRoutes } from '#lib/server/apiTokenRoutes.ts';
import { CospendApiToken } from '#models/CospendApiToken.ts';

/** DELETE: revoke one of the caller's own export tokens. */
export const DELETE = createApiTokenRoutes(CospendApiToken, (locals) =>
	requireGroup(locals, 'cospend')
).DELETE;
