import { error, json, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '$lib/server/memento/auth';
import { getCompany } from '$lib/server/memento/repo';
import { startResearch } from '$lib/server/memento/research/run';

/**
 * Start research now: { companyId } for one company (any of mine), or {} for
 * all watched companies. Runs in the background; returns the run to poll.
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	const body = await jsonBody(request);
	let companyIds: string[] | undefined;
	if (body.companyId !== undefined) {
		if (typeof body.companyId !== 'string') throw error(400, 'Bad company');
		await getCompany(user, body.companyId); // 404 for anything not mine
		companyIds = [body.companyId];
	}
	return json({ runId: await startResearch(user, { companyIds, trigger: 'manual' }) }, { status: 202 });
};
