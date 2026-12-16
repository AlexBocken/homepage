import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { _android, expect, request, test as base, type AndroidDevice, type APIRequestContext, type Page } from '@playwright/test';
import { storageStateFor } from '../e2e/helpers/auth';

export const APP = 'org.bocken.app';
export const ORIGIN = 'http://localhost:4173';
const SERIAL = process.env.ANDROID_SERIAL ?? 'emulator-5580';
const ADB = `${process.env.ANDROID_HOME ?? '/opt/android-sdk'}/platform-tools/adb`;

export const RUNTIME_PERMISSIONS = [
	'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACCESS_BACKGROUND_LOCATION', 'ACTIVITY_RECOGNITION', 'POST_NOTIFICATIONS'
].map((p) => `android.permission.${p}`);

export type Session = { tracking: boolean; recoverable: boolean; prestart: boolean; paused: boolean; pointCount: number; totalDistanceKm: number };

/** The test phone (an emulator) with the real app on it, talking to the test build. */
export class Phone {
	/** Steps of 40 m walked so far. */
	private steps = 0;
	/** The app process the connection was made for. */
	private connectedTo = 0;
	constructor(private device: AndroidDevice) {}

	adb(...args: string[]): string {
		return execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2 ** 27 }).trim();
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
		// Playwright loses track of web views when the app's process is replaced: it
		// offers those of dead ones, or misses the new one. A new connection sees right.
		let page!: Page;
		await expect(async () => {
			const pid = Number(this.pid());
			if (pid !== this.connectedTo) {
				await this.device.close();
				this.device = await connect();
				this.connectedTo = pid;
			}
			await new Promise((r) => setTimeout(r, 1_000)); // it looks twice a second
			const view = this.device.webViews().find((v) => v.pid() === pid);
			expect(view, `web view of process ${pid}`).toBeDefined();
			// Now and then, mostly after a restart of the phone, this never answers though
			// the app has long loaded. A new connection does.
			const attached = await Promise.race([
				view!.page(),
				new Promise<null>((r) => setTimeout(() => r(null), 15_000))
			]).catch(() => null);
			if (!attached) this.connectedTo = 0;
			expect(attached, 'connection to the web view').not.toBeNull();
			page = attached!;
			await page.waitForURL(`${ORIGIN}/**`, { waitUntil: 'commit', timeout: 5_000 });
		}).toPass({ timeout: 90_000 });
		await this.ready(page);
		return page;
	}
	/** Not for "load": no test needs the map tiles, which the phone can't reach. */
	async goto(page: Page, path: string): Promise<void> {
		await page.goto(ORIGIN + path, { waitUntil: 'domcontentloaded' });
		await this.ready(page);
	}
	async ready(page: Page): Promise<void> {
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	}

	/** Fresh install, logged in as `role`, with all permissions unless told otherwise. */
	async reset(role: string, permissions: string[] = RUNTIME_PERMISSIONS): Promise<Page> {
		this.shell('am', 'force-stop', APP);
		this.shell('pm', 'clear', APP);
		for (const p of permissions) this.shell('pm', 'grant', APP, p);
		this.serverReachable(true);
		const page = await this.open();
		const { cookies } = JSON.parse(readFileSync(storageStateFor(role), 'utf8'));
		await page.context().addCookies(cookies.filter((c: { domain: string; name: string }) => c.domain === 'localhost' && c.name.includes('authjs')));
		await this.goto(page, '/');
		// The first start downloads the whole app, some 800 files; not during a test.
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
		return page;
	}

	/** Before the app is killed: the web view writes a new login to disk only after some
	 *  20 s. Without it the app comes back logged out, seen as a refused connection,
	 *  since the phone has no way to the login server. */
	async loginSaved(): Promise<void> {
		await expect.poll(() => Number(this.shell(`cat /data/data/${APP}/app_webview/Default/Cookies* | grep -ac authjs || true`)), { timeout: 60_000 }).toBeGreaterThan(0);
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
		return Number(this.shell(`wc -l < /data/data/${APP}/files/gps/track.jsonl`) || 0);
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

	/** Cut the power, without the chance to write anything, and switch on again. */
	async powerCycle(): Promise<void> {
		await this.loginSaved();
		await this.device.close();
		try {
			this.shell('echo b > /proc/sysrq-trigger');
		} catch {
			// The connection goes with it
		}
		await expect(() => {
			expect(this.shell('getprop', 'sys.boot_completed')).toBe('1');
			expect(Number(this.shell('cut', '-d.', '-f1', '/proc/uptime'))).toBeLessThan(150);
		}).toPass({ timeout: 150_000, intervals: [3_000] });
		// Turned away while the phone is still busy starting
		await expect(() => {
			this.adb('root');
			// It restarts the phone's end of the link, and that cuts off whoever is on it.
			expect(this.shell('id', '-u')).toBe('0');
		}).toPass({ timeout: 30_000, intervals: [1_000] });
		this.shell('svc', 'power', 'stayon', 'true');
		this.shell(readFileSync('scripts/e2e/android-no-dns.sh', 'utf8'));
		this.serverReachable(true);
		this.wake();
		this.device = await connect();
	}
	close(): Promise<void> {
		return this.device.close();
	}

	/** Press a button in a notification, or the notification itself by its title. */
	async pressInNotification(text: string): Promise<void> {
		this.shell('cmd', 'statusbar', 'expand-notifications');
		await this.press(text);
	}
	/** Answer Android's own permission dialog. By id: the site has an "Allow" as well. */
	allow(which: 'always' | 'while-in-use' = 'always'): Promise<void> {
		const id = which === 'always' ? 'permission_allow_button' : 'permission_allow_foreground_only_button';
		return this.press(`[^"]*:id/${id}`, 'resource-id');
	}
	/** Press what carries this text (a regular expression) on the screen, whatever app it is in. */
	async press(text: string, attribute = 'text'): Promise<void> {
		await expect(async () => {
			this.shell('uiautomator', 'dump', '/sdcard/ui.xml');
			const node = this.shell('cat', '/sdcard/ui.xml').match(new RegExp(`<node[^>]* ${attribute}="${text}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i'));
			expect(node, `"${text}" on the screen`).not.toBeNull();
			const [x1, y1, x2, y2] = node!.slice(1).map(Number);
			this.shell('input', 'tap', String((x1 + x2) / 2), String((y1 + y2) / 2));
		}).toPass({ timeout: 25_000 });
	}
	closeNotifications(): void {
		this.shell('cmd', 'statusbar', 'collapse');
	}
}

async function connect(): Promise<AndroidDevice> {
	const device = (await _android.devices()).find((d) => d.serial() === SERIAL);
	if (!device) throw new Error(`${SERIAL} is not running — use \`pnpm test:android:e2e\``);
	device.setDefaultTimeout(20_000);
	return device;
}

export const test = base.extend<{ phone: Phone; api: APIRequestContext }>({
	phone: async ({}, use, testInfo) => {
		const phone = new Phone(await connect());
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
		await phone.close();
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
