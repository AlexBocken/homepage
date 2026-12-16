import { existsSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// The looping animation on an exercise page. The loops aren't in git (`pnpm motion
// render` makes them), so a checkout without them has nothing to show.

test.use({ storageState: storageStateFor('fitness') });
test.skip(!existsSync('static/fitness/motion/squat-barbell.webm'), 'no exercise loops in this checkout');

const PAGE = '/fitness/exercises/squat-barbell';
const loop = (page: Page) => page.getByRole('button', { name: /(Pause|Play) animation/ });
const source = (page: Page) => page.locator('video').evaluate((v: HTMLVideoElement) => new URL(v.currentSrc).pathname);

/** Some exercise that has no loop yet. Which ones do changes with every render, so ask. */
async function withoutLoop(page: Page): Promise<{ id: string; name: string }> {
	const res = await page.request.get('/api/fitness/exercises/catalog?lang=en');
	const { exercises } = (await res.json()) as { exercises: { id: string; name: string; thumbnail?: string }[] };
	const plain = exercises.find((e) => !e.thumbnail);
	test.skip(!plain, 'every exercise has a loop');
	return plain!;
}

test('plays a transparent loop that a tap pauses', async ({ page }) => {
	await gotoHydrated(page, PAGE);
	await expect(page.locator('video source')).toHaveAttribute('src', /^\/fitness\/motion\/squat-barbell\.webm\?v=\w+$/);
	await expect.poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);

	await expect(loop(page)).toHaveAccessibleName(/Pause animation/);
	await loop(page).click();
	await expect(loop(page)).toHaveAccessibleName(/Play animation/);
	expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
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

	test('waits for a tap', async ({ page }) => {
		await gotoHydrated(page, PAGE);
		await expect(loop(page)).toHaveAccessibleName(/Play animation/);
		await loop(page).click();
		await expect(loop(page)).toHaveAccessibleName(/Pause animation/);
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

		// Paused stays paused when the file is swapped. (Playwright's Chromium has no H.264 decoder and
		// never starts these files, so this only bites in a browser that has one.)
		if (await page.locator('video').evaluate((v: HTMLVideoElement) => !v.paused)) await loop(page).click();
		await expect(loop(page)).toHaveAccessibleName(/Play animation/);
		await setTheme('dark');
		await expect.poll(() => source(page)).toBe('/fitness/motion/squat-barbell-dark.mp4');
		expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
	});
});
