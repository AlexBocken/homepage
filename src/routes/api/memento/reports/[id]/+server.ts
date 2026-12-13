import { error, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { deleteReport, dismissReport, getReport } from '#lib/server/memento/repo.ts';
import { startReportRead } from '#lib/server/memento/research/report.ts';

export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	return Response.json(await getReport(user, params.id!));
};

/** { action: 'read' } — read it (a suggestion, or again); { action: 'dismiss' } — not this one. */
export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = await mementoUser(locals);
	const { action } = await jsonBody(request);
	await getReport(user, params.id!); // 404 for anything not mine
	if (action === 'read') await startReportRead(user, params.id!);
	else if (action === 'dismiss') await dismissReport(user, params.id!);
	else throw error(400, 'Unknown action');
	return Response.json(await getReport(user, params.id!));
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	await deleteReport(user, params.id!);
	return new Response(null, { status: 204 });
};
