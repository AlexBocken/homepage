import { error, type RequestHandler } from '@sveltejs/kit';
import { mementoUser } from '$lib/server/memento/auth';
import { reportFile } from '$lib/server/memento/repo';
import { readReportPdf } from '$lib/server/memento/reportFiles';

// An uploaded report PDF — only to the user whose report it is.
export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await mementoUser(locals);
	const file = await reportFile(user, params.id!);
	if (!file) throw error(404, 'Not found');
	const bytes = await readReportPdf(user, file);
	return new Response(new Uint8Array(bytes), {
		headers: {
			'Content-Type': 'application/pdf',
			'Content-Disposition': 'inline',
			'X-Content-Type-Options': 'nosniff',
			'Cache-Control': 'private, max-age=3600'
		}
	});
};
