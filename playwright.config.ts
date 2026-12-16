import { defineConfig, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Load .env.test into process.env (no dotenv dependency). Both the webServer
// (build/runtime env for $env/static + $env/dynamic) and auth.setup (test-user
// password) read from here. Real environment variables win over the file.
function loadEnvTest() {
	let raw: string;
	try {
		raw = readFileSync(resolve(process.cwd(), '.env.test'), 'utf8');
	} catch {
		return;
	}
	for (const line of raw.split('\n')) {
		const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
		if (!m) continue;
		const key = m[1];
		let val = m[2].trim();
		if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
			val = val.slice(1, -1);
		}
		if (process.env[key] === undefined) process.env[key] = val;
	}
}
loadEnvTest();

const PORT = 4173;
const STAND_IN_PORT = 4443;

/** `E2E_SERVER=dev` runs against `vite dev` instead of the test build: no build
 *  to wait for while writing a spec, but also not what gets deployed. */
const DEV = process.env.E2E_SERVER === 'dev';

/** Scratch specs of one's own live in the gitignored .tmp/. */
const SCRATCH = /\/\.tmp\//;

/** Specs that start, finish or discard e2e_fitness's active workout. */
const ACTIVE_WORKOUT_SPECS = /fitness\/(workout|workout-edit|workout-restore|gps-reattach|snap-to-paths)\.spec\.ts$/;
/** The service worker: needs the build, and a server of its own per test. */
const PWA_SPECS = /\/pwa\/.*\.spec\.ts$/;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	workers: process.env.CI ? 2 : undefined,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],

	timeout: 45_000,
	expect: { timeout: 10_000 },

	use: {
		baseURL: BASE_URL,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		launchOptions: {
			args: [
				// The app loads photos, stickers and avatars from https://bocken.org.
				// Nothing in a test may reach the real site, so the name leads to
				// scripts/e2e/bocken-stand-in.mjs. Unlike page.route(), this also
				// holds for requests made by the service worker.
				`--host-resolver-rules=MAP bocken.org 127.0.0.1:${STAND_IN_PORT}, MAP *.bocken.org ~NOTFOUND`,
				'--ignore-certificate-errors'
			]
		}
	},

	projects: [
		// Logs every role into Authentik once and saves storageState.
		{ name: 'setup', testMatch: /auth\.setup\.ts/ },
		{
			name: 'chromium',
			dependencies: ['setup'],
			testMatch: /.*\.spec\.ts/,
			testIgnore: [ACTIVE_WORKOUT_SPECS, PWA_SPECS, SCRATCH],
			use: { ...devices['Desktop Chrome'] }
		},
		// The specs that drive e2e_fitness's one in-progress workout, one at a time:
		// starting, finishing or discarding it in one file ends whatever another
		// file was in the middle of. Everything else stays fully parallel.
		{
			name: 'chromium-workout',
			dependencies: ['setup'],
			testMatch: ACTIVE_WORKOUT_SPECS,
			testIgnore: SCRATCH,
			workers: 1,
			use: { ...devices['Desktop Chrome'] }
		},
		...(DEV
			? []
			: [
					{
						name: 'pwa',
						dependencies: ['setup'], // logout.spec.ts
						testMatch: PWA_SPECS,
						workers: 3,
						use: { ...devices['Desktop Chrome'] }
					}
				]),
		// Opt-in page-HTML snapshots (tests/e2e/snapshots/*.snap.ts), for "record a
		// baseline before a refactor, compare after". Only defined when
		// HTML_SNAPSHOT=1, so a normal run neither lists nor pays for it; the
		// `.snap.ts` suffix keeps the chromium project from picking it up either.
		// Baselines land in tests/e2e/.tmp/ (gitignored): they depend on the cloned
		// dev content and the current day, so they are never committed.
		...(process.env.HTML_SNAPSHOT
			? [
					{
						name: 'html-snapshots',
						dependencies: ['setup'],
						testMatch: /snapshots\/.*\.snap\.ts$/,
						snapshotPathTemplate: '{testDir}/.tmp/html-snapshots/{arg}{ext}',
						use: { ...devices['Desktop Chrome'] }
					}
				]
			: [])
	],

	// The app under test. Requires the docker stack (Mongo + Authentik) already up
	// and provisioned/seeded — see scripts/e2e/run.sh.
	webServer: [
		{
			name: 'bocken.org stand-in',
			command: `PORT=${STAND_IN_PORT} node scripts/e2e/bocken-stand-in.mjs`,
			port: STAND_IN_PORT,
			reuseExistingServer: !process.env.CI
		},
		DEV
			? {
					name: 'vite dev',
					// Own deps cache, so it can run next to the everyday dev server (see vite.config.ts)
					// This also reads the everyday .env: a DEV_AUTH_AS there would make
					// every anonymous request act as that user and void the logged-out
					// checks. A real (empty) env var outranks the file.
					command: `DEV_AUTH_AS= VITE_CACHE_DIR=node_modules/.vite-e2e pnpm exec vite dev --port ${PORT} --host 127.0.0.1`,
					url: BASE_URL,
					// Lets a dev server started by hand be reused during local iteration.
					reuseExistingServer: !process.env.CI,
					timeout: 120_000,
					stdout: 'ignore' as const,
					stderr: 'pipe' as const
				}
			: {
					name: 'test build',
					command: `PORT=${PORT} node scripts/e2e/serve.mjs`,
					url: BASE_URL,
					// Never reuse: it could be a dev server, or an older build.
					reuseExistingServer: false,
					timeout: 60_000,
					stdout: 'ignore' as const,
					stderr: 'pipe' as const
				}
	]
});
