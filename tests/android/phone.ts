import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { _android, expect, request, test as base, type AndroidDevice, type APIRequestContext, type Page } from '@playwright/test';
import { storageStateFor } from '../e2e/helpers/auth';

export const APP = 'org.bocken.app';
export const ORIGIN = 'http://localhost:4173';
const SERIAL = process.env.ANDROID_SERIAL ?? 'emulator-5580';
const ADB = `${process.env.ANDROID_HOME ?? '/opt/android-sdk'}/platform-tools/adb`;

const RUNTIME_PERMISSIONS = [
	'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACCESS_BACKGROUND_LOCATION', 'ACTIVITY_RECOGNITION', 'POST_NOTIFICATIONS'
].map((p) => `android.permission.${p}`);

export type Session = { tracking: boolean; recoverable: boolean; prestart: boolean; paused: boolean; pointCount: number; totalDistanceKm: number };

/** The test phone (an emulator) with the real app on it, talking to the test build. */
export class Phone {
	/** Steps of 40 m walked so far. */
	private steps = 0;
	constructor(private readonly device: AndroidDevice) {}

	adb(...args: string[]): string {
		return execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', timeout: 30_000 }).trim();
	}
	shell(...args: string[]): string {
		return this.adb('shell', ...args);
	}

	/** The app's process, or null when there is none. */
	pid(): string | null {
		try {
			return this.shell('pidof', APP) || null;
		} catch {
			return null;
		}
	}

	/** As from the home screen. Returns the page in the app's web view. */
	async open(): Promise<Page> {
		this.shell('am', 'start', '-W', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-n', `${APP}/.MainActivity`);
		// The view of the process that runs now: Playwright still lists those of dead
		// ones for a while, and would try to connect to them for minutes.
		let page!: Page;
		await expect(async () => {
			const pid = Number(this.pid());
			const view = this.device.webViews().find((v) => v.pkg() === APP && v.pid() === pid);
			expect(view, `web view of process ${pid}`).toBeDefined();
			page = await view!.page();
			await page.waitForURL(`${ORIGIN}/**`, { waitUntil: 'commit', timeout: 5_000 });
		}).toPass({ timeout: 40_000 });
		await this.ready(page);
		return page;
	}
	/** Not for "load": that waits for map tiles, which the phone can't reach. */
	async goto(page: Page, path: string): Promise<void> {
		await page.goto(ORIGIN + path, { waitUntil: 'domcontentloaded' });
		await this.ready(page);
	}
	async ready(page: Page): Promise<void> {
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	}

	/** Fresh install, all permissions granted, logged in as `role`. */
	async reset(role: string): Promise<Page> {
		this.shell('am', 'force-stop', APP);
		this.shell('pm', 'clear', APP);
		for (const p of RUNTIME_PERMISSIONS) this.shell('pm', 'grant', APP, p);
		this.serverReachable(true);
		const page = await this.open();
		const { cookies } = JSON.parse(readFileSync(storageStateFor(role), 'utf8'));
		await page.context().addCookies(cookies.filter((c: { domain: string; name: string }) => c.domain === 'localhost' && c.name.includes('authjs')));
		await this.goto(page, '/');
		// The first start downloads the whole app, some 800 files, and `adb reverse`
		// refuses connections while it is that busy.
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
		return page;
	}

	/** Cuts the phone off from the test server; that is its only connection anyway. */
	serverReachable(yes: boolean): void {
		// Not again when it is there: replacing the link can leave none for a while.
		const there = this.adb('reverse', '--list').includes('tcp:4173');
		if (yes && !there) this.adb('reverse', 'tcp:4173', 'tcp:4173');
		if (!yes && there) this.adb('reverse', '--remove', 'tcp:4173');
	}

	place(): void {
		this.adb('emu', 'geo', 'fix', '8.0', String(47 + this.steps * 0.00036), '500');
	}
	/** Walk north in steps of 40 m, one per fix (the app asks for one every 3 s). */
	async walk(steps: number): Promise<void> {
		for (let i = 0; i < steps; i++) {
			this.steps++;
			this.place();
			await new Promise((r) => setTimeout(r, 3_200));
		}
	}

	/** The service's state. Asked through the page. */
	session(page: Page): Promise<Session> {
		return page.evaluate(() => JSON.parse((window as any).AndroidBridge.getSessionState()));
	}
	/** Points written so far; works without the app open, too. */
	pointsOnDisk(): number {
		return Number(this.shell('run-as', APP, 'sh', '-c', "'wc -l < files/gps/track.jsonl'").trim() || 0);
	}

	/** Titles and texts of the app's notifications. */
	notifications(): string[] {
		const dump = this.shell('dumpsys', 'notification', '--noredact');
		return dump
			.split(/NotificationRecord\(/)
			.filter((r) => r.includes(`pkg=${APP}`))
			.map((r) => ['title', 'text'].map((k) => r.match(new RegExp(`android\\.${k}=\\w+ \\((.*)\\)`))?.[1] ?? '').join(' | '));
	}
	/** Screen on, no lock screen in front of the app. */
	wake(): void {
		this.shell('input', 'keyevent', 'KEYCODE_WAKEUP');
		this.shell('wm', 'dismiss-keyguard');
	}

	/** Press a button in a notification. */
	async pressInNotification(text: string): Promise<void> {
		this.shell('cmd', 'statusbar', 'expand-notifications');
		await expect(async () => {
			this.shell('uiautomator', 'dump', '/sdcard/ui.xml');
			const node = this.shell('cat', '/sdcard/ui.xml').match(new RegExp(`<node[^>]*text="${text}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i'));
			expect(node, `"${text}" on the screen`).not.toBeNull();
			const [x1, y1, x2, y2] = node!.slice(1).map(Number);
			this.shell('input', 'tap', String((x1 + x2) / 2), String((y1 + y2) / 2));
		}).toPass({ timeout: 25_000 });
	}
	closeNotifications(): void {
		this.shell('cmd', 'statusbar', 'collapse');
	}
}

export const test = base.extend<{ phone: Phone; api: APIRequestContext }, { device: AndroidDevice }>({
	device: [
		async ({}, use) => {
			const device = (await _android.devices()).find((d) => d.serial() === SERIAL);
			if (!device) throw new Error(`${SERIAL} is not running — use \`pnpm test:android:e2e\``);
			device.setDefaultTimeout(20_000);
			await use(device);
			await device.close();
		},
		{ scope: 'worker' }
	],
	phone: async ({ device }, use, testInfo) => {
		const phone = new Phone(device);
		phone.adb('logcat', '-c');
		await use(phone);
		if (testInfo.status !== testInfo.expectedStatus) {
			// To files: the list reporter drops attachments that are only in memory.
			const shot = execFileSync(ADB, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { maxBuffer: 2 ** 26 });
			writeFileSync(testInfo.outputPath('phone.png'), shot);
			writeFileSync(
				testInfo.outputPath('phone.log'),
				`links: ${phone.adb('reverse', '--list')}\nprocess: ${phone.pid()}\n${phone.adb('logcat', '-d')}`
			);
		}
		phone.serverReachable(true);
		phone.wake();
		phone.shell('am', 'force-stop', APP);
	},
	/** The fitness user outside the phone, to look at what was saved. */
	api: async ({}, use) => {
		const api = await request.newContext({
			baseURL: ORIGIN, storageState: storageStateFor('fitness'), extraHTTPHeaders: { origin: ORIGIN }
		});
		await use(api);
		await api.delete('/api/fitness/workout/active');
		await api.dispose();
	}
});
export { expect };
