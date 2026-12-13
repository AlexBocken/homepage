import { error, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { getCompany, getReport } from '#lib/server/memento/repo.ts';
import { findReportNow } from '#lib/server/memento/research/report.ts';

/** { companyId } — search for its latest annual report now; the suggestion (or null). */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	const { companyId } = await jsonBody(request);
	if (typeof companyId !== 'string') throw error(400, 'Bad company');
	await getCompany(user, companyId);
	const r = await findReportNow(user, companyId);
	return Response.json({ searched: r.searched, report: r.id ? await getReport(user, r.id) : null });
};
