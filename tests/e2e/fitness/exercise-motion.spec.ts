import { existsSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// The looping animation on an exercise page. The loops aren't in git (`pnpm motion
// render` makes them), so a checkout without them has nothing to show.

test.use({ storageState: storageStateFor('fitness') });
test.skip(!existsSync('static/fitness/motion/squat-barbell.webm'), 'no exercise loops in this checkout');

const PAGE = '/fitness/exercises/squat-barbell';
/** The animation on the page: a link to its large view where there is one, else a button that pauses it. */
const loop = (page: Page) => page.locator('.motion');
const small = (page: Page) => page.locator('video').first();
const source = (page: Page) => page.locator('video').first().evaluate((v: HTMLVideoElement) => new URL(v.currentSrc).pathname);

/** Some exercise that has no loop yet. Which ones do changes with every render, so ask. */
async function withoutLoop(page: Page): Promise<{ id: string; name: string }> {
	const res = await page.request.get('/api/fitness/exercises/catalog?lang=en');
	const { exercises } = (await res.json()) as { exercises: { id: string; name: string; thumbnail?: string }[] };
	const plain = exercises.find((e) => !e.thumbnail);
	test.skip(!plain, 'every exercise has a loop');
	return plain!;
}

test('plays a transparent loop', async ({ page }) => {
	await gotoHydrated(page, PAGE);
	await expect(page.locator('video source')).toHaveAttribute('src', /^\/fitness\/motion\/squat-barbell\.webm\?v=\w+$/);
	await expect.poll(() => small(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
});

test('opens large, in 4K, at a chosen speed, and goes on where it was', async ({ page }) => {
	test.skip(!existsSync('static/fitness/motion/squat-barbell-4k.webm'), 'no 4K loop in this checkout');
	await gotoHydrated(page, PAGE);
	// A tap opens it, rather than pausing the small one.
	const expand = page.getByRole('link', { name: /Full screen/ });
	await expect(expand).toHaveAttribute('href', /^\/fitness\/motion\/squat-barbell-4k\.webm\?v=\w+$/);
	await expect.poll(() => small(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.5);

	await expand.click();
	const view = page.getByRole('dialog', { name: /in full screen|full screen/i });
	await expect(view).toBeVisible();
	const big = view.locator('video');
	await expect(big).toHaveAttribute('src', /squat-barbell-4k\.webm/);
	// The 4K file only now, and from about where the small one was.
	await expect.poll(() => big.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
	expect(await big.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3);
	expect(await page.locator('video').first().evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);

	await view.getByRole('button', { name: '½×' }).click();
	await expect(view.getByRole('button', { name: '½×' })).toHaveAttribute('aria-pressed', 'true');
	expect(await big.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(0.5);
	await expect(view.getByRole('button', { name: /(Pause|Play) animation/ })).toHaveCount(0);
	await big.click();
	expect(await big.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);

	await view.getByRole('button', { name: 'Close full screen' }).click();
	await expect(view).toBeHidden();
	await expect(page.locator('video')).toHaveCount(1);
	await expect.poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);

	// Esc closes it too.
	await expand.click();
	await expect(view).toBeVisible();
	await page.keyboard.press('Escape');
	if (await view.isVisible()) await page.keyboard.press('Escape'); // the first one may only leave the browser's full screen
	await expect(view).toBeHidden();
});

test('stands beside every tab on a wide screen', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await gotoHydrated(page, PAGE);
	const figure = (await loop(page).boundingBox())!;
	const steps = (await page.locator('.instructions').boundingBox())!;
	expect(steps.x + steps.width).toBeLessThanOrEqual(figure.x);
	expect(steps.y).toBeLessThan(figure.y + figure.height);

	await page.getByRole('button', { name: 'History' }).click();
	await expect(page.locator('.instructions')).toHaveCount(0);
	await expect(loop(page)).toBeVisible();
});

test('comes before the text on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await gotoHydrated(page, PAGE);
	const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
	const figure = (await loop(page).boundingBox())!;
	expect(figure.y + figure.height / 2).toBeLessThan(844);
	expect(await top('.instructions')).toBeGreaterThan(figure.y + figure.height / 2);
	expect(await top('.muscle-map')).toBeGreaterThan(await top('.instructions'));

	await page.getByRole('button', { name: 'History' }).click();
	await expect(loop(page)).toBeHidden();
});

test('the list and the similar exercises show an icon where there is a loop', async ({ page }) => {
	// Drawn: an outline that isn't found in the file has no size.
	const size = (part: ReturnType<Page['locator']>) => part.evaluate((el: SVGGraphicsElement) => el.getBBox().width);
	const row = (id: string) => page.locator(`.exercise-row[href$="/${id}"]`);

	await gotoHydrated(page, '/fitness/exercises');
	const icons = page.locator('.exercise-row .icon');
	// The rows in view have theirs in the page itself, the others take it from one file.
	await expect(icons.first().locator('path.figure')).toHaveCount(1);
	const last = icons.last().locator('use.figure');
	await expect(last).toHaveAttribute('href', /^\/fitness\/motion\/icons\.svg\?v=\w+#[\w-]+$/);
	await expect.poll(() => size(last)).toBeGreaterThan(50);

	await gotoHydrated(page, '/fitness/exercises?q=squat');
	expect(await size(row('squat-barbell').locator('.figure'))).toBeGreaterThan(50);
	expect(await size(row('squat-barbell').locator('.gear'))).toBeGreaterThan(50);

	await gotoHydrated(page, PAGE);
	expect(await size(page.locator('header.title .figure'))).toBeGreaterThan(50);
	expect(await size(page.locator('.similar-card[href$="/lunge-dumbbell"] .figure'))).toBeGreaterThan(50);
});

test('an exercise without a loop shows no video and no icon', async ({ page }) => {
	const { id, name } = await withoutLoop(page);
	await gotoHydrated(page, `/fitness/exercises?q=${encodeURIComponent(name)}`);
	const row = page.locator(`.exercise-row[href$="/${id}"]`);
	await expect(row).toBeVisible();
	await expect(row.locator('.icon')).toHaveCount(0);

	await gotoHydrated(page, `/fitness/exercises/${id}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	await expect(page.locator('video')).toHaveCount(0);
});

test.describe('with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('stands still, also in the large view, until asked', async ({ page }) => {
		await gotoHydrated(page, PAGE);
		await expect.poll(() => small(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
		await loop(page).click();
		const view = page.getByRole('dialog');
		const big = view.locator('video');
		await expect.poll(() => big.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
		expect(await big.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
		// No play button: picking a speed starts it.
		await view.getByRole('button', { name: '½×' }).click();
		await expect.poll(() => big.evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
	});
});

test.describe('on Apple devices', () => {
	test.use({
		colorScheme: 'dark',
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
	});

	test('plays the loop on the page colour, and follows the theme switch', async ({ page }) => {
		await gotoHydrated(page, PAGE);
		await expect.poll(() => source(page)).toBe('/fitness/motion/squat-barbell-dark.mp4');

		const setTheme = (theme: string) => page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
		await setTheme('light');
		await expect.poll(() => source(page)).toBe('/fitness/motion/squat-barbell-light.mp4');
		if (existsSync('static/fitness/motion/squat-barbell-4k-light.mp4')) {
			await expect(page.getByRole('link', { name: /Full screen/ })).toHaveAttribute('href', /squat-barbell-4k-light\.mp4/);
		}

		// Paused stays paused when the file is swapped. (Playwright's Chromium has no H.264 decoder and
		// never starts these files, so this only bites in a browser that has one.)
		await small(page).evaluate((v: HTMLVideoElement) => v.pause());
		await setTheme('dark');
		await expect.poll(() => source(page)).toBe('/fitness/motion/squat-barbell-dark.mp4');
		expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
	});
});
