import { error, type RequestHandler } from '@sveltejs/kit';
import { jsonBody, mementoUser } from '#lib/server/memento/auth.ts';
import { createReport, getCompany, listReports } from '#lib/server/memento/repo.ts';
import { storeReportPdf } from '#lib/server/memento/reportFiles.ts';
import { startReportRead } from '#lib/server/memento/research/report.ts';
import { guessYear } from '#lib/server/memento/research/reportText.ts';
import { REPORT_KINDS, type ReportKind } from '#lib/memento/types.ts';

/** ?companyId= — that company's reports. */
export const GET: RequestHandler = async ({ locals, url }) => {
	const user = await mementoUser(locals);
	const companyId = url.searchParams.get('companyId');
	if (!companyId) throw error(400, 'companyId required');
	return Response.json(await listReports(user, { companyId }));
};

/**
 * Add a report and start reading it: JSON { companyId, url, kind?, year? }
 * for a link, or multipart { companyId, file, kind?, year? } for a PDF.
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await mementoUser(locals);
	const multipart = (request.headers.get('content-type') ?? '').startsWith('multipart/form-data');
	let fields: Record<string, unknown>;
	let file: File | null = null;
	if (multipart) {
		const form = await request.formData();
		fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'));
		const f = form.get('file');
		if (!(f instanceof File) || !f.size) throw error(400, 'No file');
		file = f;
	} else fields = await jsonBody(request);

	if (typeof fields.companyId !== 'string') throw error(400, 'Bad company');
	await getCompany(user, fields.companyId); // 404 for anything not mine
	const kind: ReportKind = REPORT_KINDS.includes(fields.kind as ReportKind) ? (fields.kind as ReportKind) : 'annual';
	let url = '';
	if (!file) {
		if (typeof fields.url !== 'string') throw error(400, 'Link or file required');
		try {
			const u = new URL(fields.url.trim());
			if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error();
			url = u.toString();
		} catch {
			throw error(400, 'Not a valid link');
		}
	}
	const title = file ? file.name.replace(/\.pdf$/i, '') : decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '').replace(/\.pdf$/i, '');
	const yearIn = Number(fields.year);
	const year = Number.isInteger(yearIn) && yearIn >= 1990 && yearIn <= new Date().getFullYear() ? yearIn : guessYear(`${title} ${url}`, kind);
	const stored = file ? await storeReportPdf(user, file) : '';
	const report = await createReport(user, { companyId: fields.companyId, kind, year, title, url, file: stored });
	await startReportRead(user, report._id);
	return Response.json(report, { status: 201 });
};
