/**
 * Memento photo storage. Files live under `$IMAGE_DIR/memento/<user>/` with
 * random names — never under the public static path — and are only ever served
 * through /api/memento/photos/[file] after repo.ownsPhoto() confirms the
 * requesting user holds a record that references the file.
 */
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { error } from '@sveltejs/kit';
import { IMAGE_DIR } from '$app/env/private';
import { linkedinPhoto } from '#lib/memento/quickadd.ts';

const FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
const ACCEPTED = ['jpeg', 'png', 'webp', 'heif', 'avif'];
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

export const isPhotoFile = (f: string) => FILE_RE.test(f);

/** Per-user directory. Nicknames are folded to a safe path segment. */
function userDir(user: string): string {
	if (!IMAGE_DIR) throw error(500, 'IMAGE_DIR not configured');
	const seg = user.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || '_';
	return join(IMAGE_DIR, 'memento', seg);
}

/**
 * Decode, re-encode and store an uploaded photo. Re-encoding means only an
 * image we produced lands on disk, and it strips EXIF — GPS included, so a
 * leaked file can't reveal where a meeting happened. Returns the filename.
 */
export async function storePhoto(user: string, file: File): Promise<string> {
	if (file.size > MAX_PHOTO_BYTES) throw error(400, 'Image too large');
	const input = Buffer.from(await file.arrayBuffer());
	let format: string | undefined;
	try {
		({ format } = await sharp(input, { failOn: 'error' }).metadata());
	} catch {
		format = undefined;
	}
	if (!format || !ACCEPTED.includes(format)) throw error(400, 'Not a supported image');

	let full: Buffer;
	let thumb: Buffer;
	try {
		full = await sharp(input, { failOn: 'error' })
			.rotate()
			.resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 82 })
			.toBuffer();
		thumb = await sharp(full)
			.resize({ width: 320, height: 320, fit: 'cover', position: 'attention' })
			.webp({ quality: 75 })
			.toBuffer();
	} catch {
		throw error(400, 'Could not process image');
	}

	const dir = userDir(user);
	await mkdir(join(dir, 'thumb'), { recursive: true });
	const name = `${randomUUID()}.webp`;
	await writeFile(join(dir, name), full);
	await writeFile(join(dir, 'thumb', name), thumb);
	return name;
}

/**
 * Store a logo: kept whole (no crop), transparency preserved, at most 256 px.
 * SVG is accepted and rasterised here, so no uploaded markup is ever served.
 */
export async function storeIcon(user: string, file: File): Promise<string> {
	if (file.size > MAX_PHOTO_BYTES) throw error(400, 'Image too large');
	const input = Buffer.from(await file.arrayBuffer());
	let format: string | undefined;
	try {
		({ format } = await sharp(input, { failOn: 'error' }).metadata());
	} catch {
		format = undefined;
	}
	if (!format || ![...ACCEPTED, 'svg'].includes(format)) throw error(400, 'Not a supported image');
	let out: Buffer;
	try {
		out = await sharp(input, { failOn: 'error', density: 300 })
			.rotate()
			.resize({ width: 256, height: 256, fit: 'inside', withoutEnlargement: format !== 'svg' })
			.webp({ quality: 90, alphaQuality: 100 })
			.toBuffer();
	} catch {
		throw error(400, 'Could not process image');
	}
	const dir = userDir(user);
	await mkdir(join(dir, 'thumb'), { recursive: true });
	const name = `${randomUUID()}.webp`;
	// Small already: the "thumb" is the same file.
	await writeFile(join(dir, name), out);
	await writeFile(join(dir, 'thumb', name), out);
	return name;
}

/** A region of an image as fractions (0–1) of its width and height. */
export interface CropBox {
	x: number;
	y: number;
	w: number;
	h: number;
}

/**
 * Cut a region (e.g. one face in a group photo) out of one of `user`'s stored
 * photos into a new photo file: 1600 px max, plus a 320 px thumbnail.
 */
export async function cropPhoto(user: string, file: string, box: CropBox): Promise<string> {
	const src = await readPhoto(user, file, false);
	if (!src) throw error(404, 'Photo not found');
	const clamp = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
	const { width = 0, height = 0 } = await sharp(src).metadata();
	const left = Math.round(clamp(box.x) * width);
	const top = Math.round(clamp(box.y) * height);
	const w = Math.min(width - left, Math.round(clamp(box.w) * width));
	const h = Math.min(height - top, Math.round(clamp(box.h) * height));
	if (w < 16 || h < 16) throw error(400, 'Crop too small');
	let full: Buffer;
	let thumb: Buffer;
	try {
		full = await sharp(src)
			.extract({ left, top, width: w, height: h })
			.resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 85 })
			.toBuffer();
		thumb = await sharp(full).resize({ width: 320, height: 320, fit: 'cover' }).webp({ quality: 78 }).toBuffer();
	} catch {
		throw error(400, 'Could not crop image');
	}
	const dir = userDir(user);
	await mkdir(join(dir, 'thumb'), { recursive: true });
	const name = `${randomUUID()}.webp`;
	await writeFile(join(dir, name), full);
	await writeFile(join(dir, 'thumb', name), thumb);
	return name;
}

/** Read a stored photo of `user`, or null if missing. Caller checks ownership. */
export async function readPhoto(user: string, file: string, thumb: boolean): Promise<Buffer | null> {
	if (!isPhotoFile(file)) return null;
	const dir = userDir(user);
	try {
		return await readFile(thumb ? join(dir, 'thumb', file) : join(dir, file));
	} catch {
		if (thumb) {
			try {
				return await readFile(join(dir, file));
			} catch {
				return null;
			}
		}
		return null;
	}
}

/** Best-effort removal of photo files (full + thumb). */
export async function deletePhotoFiles(user: string, files: string[]): Promise<void> {
	const dir = userDir(user);
	await Promise.all(
		files.filter(isPhotoFile).flatMap((f) => [
			unlink(join(dir, f)).catch(() => {}),
			unlink(join(dir, 'thumb', f)).catch(() => {})
		])
	);
}

/**
 * A profile photo from LinkedIn's image CDN (the bookmarklet hands us its
 * address). Only *.licdn.com over https, no redirects elsewhere, capped like an
 * upload; the result goes through storePhoto like any upload.
 */
export async function fetchLinkedinPhoto(url: string, fetchImpl: typeof fetch = fetch): Promise<File> {
	const safe = linkedinPhoto(url);
	if (!safe) throw error(400, 'Not a LinkedIn photo');
	let res: Response;
	try {
		res = await fetchImpl(safe, { redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { Accept: 'image/*' } });
	} catch {
		throw error(502, 'Could not fetch the photo');
	}
	// LinkedIn's photo links expire after a while: then it's a 403/404.
	if (!res.ok) throw error(502, `Could not fetch the photo (${res.status})`);
	if (Number(res.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES) throw error(400, 'Image too large');
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (bytes.length > MAX_PHOTO_BYTES) throw error(400, 'Image too large');
	return new File([bytes], 'linkedin.jpg', { type: res.headers.get('content-type') ?? 'image/jpeg' });
}
