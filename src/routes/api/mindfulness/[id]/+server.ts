import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { MINDFULNESS_USERS } from '#lib/config/users.ts';
import { resolveTrack } from '#lib/server/mindfulness.ts';
import type { RequestHandler } from './$types';

/**
 * Streams one mindfulness recording. The hook already gates /api/mindfulness;
 * the check is repeated so the endpoint never depends on it alone.
 *
 * Honours `Range` — Safari on iOS won't play (or seek in) audio from a server
 * that answers every request with the whole file.
 */
export const GET: RequestHandler = async ({ params, request, locals }) => {
	const session = locals.session ?? (await locals.auth());
	const nickname = session?.user?.nickname?.toLowerCase();
	if (!nickname) error(401, 'Authentication required.');
	if (!MINDFULNESS_USERS.includes(nickname)) error(403, 'Forbidden');

	if (!/^\d+$/.test(params.id)) error(404, 'Not found');
	const found = await resolveTrack(params.id);
	if (!found) error(404, 'Not found');
	const { filePath, size } = found;

	const headers: Record<string, string> = {
		'Content-Type': 'audio/mpeg',
		'Accept-Ranges': 'bytes',
		'Cache-Control': 'private, max-age=86400'
	};

	const range = request.headers.get('range');
	const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
	if (range && !match) {
		return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
	}

	if (match) {
		let start: number;
		let end: number;
		if (match[1] === '') {
			// Suffix range: the last N bytes.
			const suffix = Number(match[2]);
			start = Math.max(0, size - suffix);
			end = size - 1;
		} else {
			start = Number(match[1]);
			end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
		}
		if (start > end || start >= size) {
			return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
		}
		const body = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream;
		return new Response(body, {
			status: 206,
			headers: {
				...headers,
				'Content-Range': `bytes ${start}-${end}/${size}`,
				'Content-Length': String(end - start + 1)
			}
		});
	}

	const body = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
	return new Response(body, { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
};
