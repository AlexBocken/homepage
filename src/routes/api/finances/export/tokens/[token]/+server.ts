import { requireFinanceOwner } from '#lib/server/middleware/auth.ts';
import { createApiTokenRoutes } from '#lib/server/apiTokenRoutes.ts';
import { FinanceApiToken } from '#models/FinanceApiToken.ts';

/** DELETE: revoke one of the owner's own export tokens. */
export const DELETE = createApiTokenRoutes(FinanceApiToken, requireFinanceOwner).DELETE;
