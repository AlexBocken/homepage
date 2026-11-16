/**
 * The mindfulness recordings: plain MP3 files in one directory, listed and
 * streamed by the gated /achtsamkeit page and /api/mindfulness/[id] endpoint.
 *
 * They deliberately do NOT live under static/: adapter-node serves static
 * files before `handle` runs, so anything there is public. Production points
 * MINDFULNESS_DIR at data/mindfulness/ beside dist/ (systemd drop-in, synced
 * by scripts/deploy.sh); dev falls back to the gitignored ./data/mindfulness/.
 *
 * File names carry the metadata: `<n> <Title> - <Speaker> [<note>].mp3`. The
 * leading number orders the list, the bracketed note is dropped.
 */
import { env } from '$env/dynamic/private';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

export type Track = {
	/** Stable within a directory listing: the 1-based position. */
	id: string;
	title: string;
	speaker: string | null;
	file: string;
};

export const MINDFULNESS_DIR = env.MINDFULNESS_DIR || './data/mindfulness';

const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

function parseName(file: string): Pick<Track, 'title' | 'speaker'> {
	const base = file
		.replace(/\.mp3$/i, '')
		.replace(/\s*\[[^\]]*\]\s*/g, ' ')
		.replace(/^\s*\d+[\s._-]*/, '')
		.trim();
	const dash = base.lastIndexOf(' - ');
	return dash > 0
		? { title: base.slice(0, dash).trim(), speaker: base.slice(dash + 3).trim() || null }
		: { title: base, speaker: null };
}

export async function listTracks(): Promise<Track[]> {
	let files: string[];
	try {
		files = await readdir(MINDFULNESS_DIR);
	} catch {
		return [];
	}
	return files
		.filter((f) => /\.mp3$/i.test(f) && !f.startsWith('.'))
		.sort(collator.compare)
		.map((file, i) => ({ id: String(i + 1), file, ...parseName(file) }));
}

/** The track and its on-disk path and size, or null for an unknown id. */
export async function resolveTrack(id: string) {
	const track = (await listTracks()).find((t) => t.id === id);
	if (!track) return null;
	const filePath = path.join(MINDFULNESS_DIR, track.file);
	const { size } = await stat(filePath);
	return { track, filePath, size };
}
