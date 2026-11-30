/**
 * Uploaded report PDFs. Stored next to the photos under
 * `$IMAGE_DIR/memento/<user>/reports/` with random names, never under the
 * public static path, and served only through /api/memento/reports/[id]/pdf
 * to the user whose report references the file.
 */
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { IMAGE_DIR } from '$env/static/private';

const FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/;
export const MAX_REPORT_BYTES = 80 * 1024 * 1024;

export const isPdf = (b: Uint8Array) => b.length > 5 && Buffer.from(b.subarray(0, 5)).toString('latin1') === '%PDF-';

function reportDir(user: string): string {
	if (!IMAGE_DIR) throw error(500, 'IMAGE_DIR not configured');
	const seg = user.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || '_';
	return join(IMAGE_DIR, 'memento', seg, 'reports');
}

export async function storeReportPdf(user: string, file: File): Promise<string> {
	if (file.size > MAX_REPORT_BYTES) throw error(400, 'PDF too large');
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (!isPdf(bytes)) throw error(400, 'Not a PDF');
	const dir = reportDir(user);
	await mkdir(dir, { recursive: true });
	const name = `${randomUUID()}.pdf`;
	await writeFile(join(dir, name), bytes);
	return name;
}

export async function readReportPdf(user: string, name: string): Promise<Uint8Array> {
	if (!FILE_RE.test(name)) throw error(404, 'Not found');
	try {
		return new Uint8Array(await readFile(join(reportDir(user), name)));
	} catch {
		throw error(404, 'Not found');
	}
}

export async function deleteReportPdf(user: string, name: string): Promise<void> {
	if (!FILE_RE.test(name)) return;
	await unlink(join(reportDir(user), name)).catch(() => {});
}
