/**
 * The looping 3D animation on an exercise page. `pnpm motion render` puts three
 * files per exercise in `static/fitness/motion/`: a WebM with a transparent
 * background, and an MP4 on each theme's page colour for browsers that can't
 * show the transparency. The same in 4K, for the full-screen view, have `-4k` in their names. With them comes `icons.svg`, the flat icons of all
 * exercises for lists (`ExerciseThumbnail.svelte`).
 */

/** The files of one size. */
export type MotionFiles = { transparent: string } | { light: string; dark: string };

/** What the page shows, and, if there is one, the same in 4K for the full-screen view. */
export type ExerciseMotion = MotionFiles & { large?: MotionFiles };

/**
 * WebKit (Safari, and every browser on iOS) plays VP9 but paints the transparent
 * part black, and nothing it reports says so: only the user agent tells. Chrome
 * and its relatives name AppleWebKit too, but always with a Chrome version.
 */
export function lacksVideoTransparency(userAgent: string | null): boolean {
	return !!userAgent && /AppleWebKit\//.test(userAgent) && !/Chrom(e|ium)\//.test(userAgent);
}

/** `virtual:exercise-motion`: URL pathname → content hash of the files there are. */
type Hashes = Record<string, string>;

/** The file's URL, which changes with its content, or null when there is none. */
function fileUrl(name: string, hashes: Hashes): string | null {
	const path = `/fitness/motion/${name}`;
	return Object.hasOwn(hashes, path) ? `${path}?v=${hashes[path]}` : null;
}

/** SVG path data in a 512 x 512 square: the person, and what they train with. */
export type ExerciseIcon = { figure: string; gear?: string };

/** The file with the icons of all exercises. */
export function exerciseIconFile(hashes: Hashes): string | null {
	return fileUrl('icons.svg', hashes);
}

/** Where the icon is in that file. */
export function exerciseThumbnail(
	id: string,
	icons: Record<string, ExerciseIcon>,
	hashes: Hashes
): string | null {
	const file = exerciseIconFile(hashes);
	return file && Object.hasOwn(icons, id) ? `${file}#${id}` : null;
}

export function exerciseMotion(
	id: string,
	userAgent: string | null,
	hashes: Hashes
): ExerciseMotion | null {
	const files = (size: string): MotionFiles | null => {
		if (!lacksVideoTransparency(userAgent)) {
			const transparent = fileUrl(`${id}${size}.webm`, hashes);
			return transparent ? { transparent } : null;
		}
		const light = fileUrl(`${id}${size}-light.mp4`, hashes);
		const dark = fileUrl(`${id}${size}-dark.mp4`, hashes);
		return light && dark ? { light, dark } : null;
	};
	const shown = files('');
	const large = files('-4k');
	return shown && (large ? { ...shown, large } : shown);
}
