import { defineConfig } from 'vitest/config';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'path';

export default defineConfig({
	// No svelte.config.js any more (SvelteKit 3 reads its options from the
	// sveltekit() plugin), so the bare svelte() plugin needs its preprocess here.
	plugins: [svelte({ preprocess: vitePreprocess() })],
	test: {
		globals: true,
		environment: 'jsdom',
		setupFiles: ['./tests/setup.ts'],
		// Unit tests only. The Playwright e2e specs (tests/e2e/**) import from
		// @auth/sveltekit-incompatible @playwright/test and must NOT be picked up
		// by Vitest — they run via `pnpm test:e2e`.
		include: ['src/**/*.{test,spec}.{js,ts}', 'tests/unit/**/*.{test,spec}.{js,ts}'],
		coverage: {
			provider: 'v8',
			reporter: ['text', 'json', 'html'],
			exclude: [
				'node_modules/',
				'tests/',
				'**/*.config.{js,ts}',
				'**/*.d.ts',
				'src/routes/**/+*.{js,ts,svelte}', // Exclude SvelteKit route files from coverage
				'src/app.html'
			]
		}
	},
	resolve: {
		// Svelte ships separate client and server builds. Without the browser
		// condition, importing a component under jsdom resolves to the server build
		// and @testing-library/svelte's render() dies on "mount() is not available on
		// the server".
		conditions: ['browser'],
		alias: {
			// SvelteKit's generated env module doesn't exist outside its build, so a
			// unit test that reaches a `+server.ts` cannot resolve it. The stub
			// carries fixture constants, matching the inlined static variables.
			// Served by a plugin in vite.config.ts: no animations, unless a test mocks it.
			'virtual:exercise-motion': resolve('./tests/mocks/exerciseMotion.ts'),
			'virtual:exercise-icons': resolve('./tests/mocks/exerciseIcons.ts'),
			'$app/env/private': resolve('./tests/mocks/appEnvPrivate.ts'),
			// Same for `$app/env`; tests that care about `browser` vi.mock it.
			'$app/env': resolve('./tests/mocks/appEnvironment.ts'),
			'$app/state': resolve('./tests/mocks/appState.ts')
		}
	}
});
