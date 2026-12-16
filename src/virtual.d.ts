// Virtual modules served by plugins in vite.config.ts.

declare module 'virtual:faith-routes' {
	/** Every `/src/routes/[faithLang=faithLang]/**\/+page.svelte` path, sorted. */
	const paths: string[];
	export default paths;
}

declare module 'virtual:static-hashes' {
	/** URL pathname → content hash of every file in `static/`. */
	const hashes: Record<string, string>;
	export default hashes;
}

declare module 'virtual:exercise-motion' {
	/** URL pathname → content hash of every exercise loop in `static/fitness/motion/`. */
	const hashes: Record<string, string>;
	export default hashes;
}

declare module 'virtual:exercise-icons' {
	/** Exercise id → outlines of its icon, from `static/fitness/motion/icons.svg`. Server only: all of them are 360 kB. */
	const icons: Record<string, import('#lib/fitness/exerciseMotion.ts').ExerciseIcon>;
	export default icons;
}

// Untyped packages. chartjs-adapter-date-fns only registers itself with Chart.js
// on import (FitnessChart loads it lazily); it has no exports to type.
declare module 'chartjs-adapter-date-fns';
