import { defineConfig, devices } from '@playwright/test';
import './playwright.config'; // loads .env.test

// The real Android app in an emulator, against the same test build and stack as the
// e2e suite. Run with `pnpm test:android:e2e`, which starts all of it.
export default defineConfig({
	testDir: 'tests',
	workers: 1, // one phone
	timeout: 180_000,
	expect: { timeout: 10_000 },
	reporter: [['list']],
	outputDir: 'test-results/android',
	projects: [
		{ name: 'login', testMatch: /e2e\/auth\.setup\.ts/, use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' } },
		{ name: 'android', dependencies: ['login'], testMatch: /android\/.*\.spec\.ts/ }
	],
	webServer: {
		command: 'PORT=4173 node scripts/e2e/serve.mjs',
		url: 'http://localhost:4173',
		reuseExistingServer: false,
		timeout: 60_000
	}
});
