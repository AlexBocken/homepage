import type { PageServerLoad } from './$types';
import { requireFinanceOwner } from '#lib/server/middleware/auth.ts';
import { getOverview, getTrends } from '#lib/server/caseMath.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const user = await requireFinanceOwner(locals);
	const [overview, trends] = await Promise.all([getOverview(user.nickname), getTrends(user.nickname)]);
	return { overview, trends };
};
