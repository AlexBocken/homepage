// Virtual modules served by plugins in vite.config.ts.

declare module 'virtual:faith-routes' {
	/** Every `/src/routes/[faithLang=faithLang]/**\/+page.svelte` path, sorted. */
	const paths: string[];
	export default paths;
}

// Untyped packages. chartjs-adapter-date-fns only registers itself with Chart.js
// on import (FitnessChart loads it lazily); it has no exports to type.
declare module 'chartjs-adapter-date-fns';
