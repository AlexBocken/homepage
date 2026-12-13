import { test, expect } from '@playwright/test';
import { ANONYMOUS } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

test.use({ storageState: ANONYMOUS });

test('the catechesis hub offers the Catechism first and the commandments below', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese');
	await expect(page.getByRole('heading', { name: 'Katechese', level: 1 })).toBeVisible();
	// The hub carries no side table of contents; its pages do.
	await expect(page.locator('aside.toc')).toHaveCount(0);

	// The course stands under a head of its own, which the commandments sit below.
	await expect(page.getByRole('heading', { name: /Glaubenskurs/, level: 2 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Die Zehn Gebote Gottes', level: 3 })).toBeVisible();
	await page.locator('a.ccc-card').click();
	await expect(page).toHaveURL(/\/glaube\/katechese\/kkk$/);
});

test('a catechesis page keeps its side table of contents', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/erstes-gebot');
	await expect(page.locator('aside.toc')).toBeVisible();
});

test('the catechism’s old address still leads to it', async ({ page }) => {
	await page.goto('/glaube/katechismus/2095');
	await expect(page).toHaveURL(/\/glaube\/katechese\/kkk\/p3s3c1a1#n2095$/);
});

test('the decalogue hub leads into the introduction', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese');

	await page.getByRole('link', { name: /Ursprung und Sinn/ }).click();
	await expect(page).toHaveURL(/\/katechese\/einfuehrung$/);
	await expect(page.getByRole('heading', { name: 'Ursprung und Sinn', level: 1 })).toBeVisible();
	// Der biblische Text der zehn Worte steht auf dieser Seite, nicht mehr auf dem Hub.
	await expect(page.locator('.exodus-list li')).toHaveCount(10);
});

test('a commandment tile jumps to its own block on the hub', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese');
	await page.locator('a.cmd.active').nth(1).click();
	await expect(page).toHaveURL(/#zweites$/);
	await expect(page.locator('#zweites')).toBeVisible();
});

test('the second commandment runs from the name through the offences to the oath', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/zweites-gebot');
	await expect(page.getByRole('heading', { name: 'Der Name Gottes', level: 1 })).toBeVisible();

	await page.locator('nav.series a.pn.next').click();
	await expect(page).toHaveURL(/\/katechese\/verstoesse-gegen-den-namen$/);
	// Die Leiter führt von der Gedankenlosigkeit bis zum Sakrileg.
	await expect(page.locator('.ladder .ladder-link')).toHaveCount(5);

	await page.locator('nav.series a.pn.next').click();
	await expect(page).toHaveURL(/\/katechese\/eid-und-schwur$/);
	await expect(page.getByRole('heading', { name: 'Der Eid', level: 1 })).toBeVisible();
	await expect(page.locator('.triad .triad-node')).toHaveCount(3);

	await page.locator('nav.series a.pn.prev').click();
	await expect(page).toHaveURL(/\/katechese\/verstoesse-gegen-den-namen$/);
});

test('the reverence excursus closes the second commandment', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/eid-und-schwur');
	await page.locator('nav.series a.pn.next').click();
	await expect(page).toHaveURL(/\/katechese\/ehrfurcht$/);
	await expect(page.locator('nav.series .series-steps a')).toHaveCount(4);
	await expect(page.locator('nav.series .series-steps a.active')).toContainText('Ehrfurcht');
	await expect(page.locator('nav.series a.pn.next')).toHaveCount(0);
});

test('the third commandment has its block on the hub and a page of its own', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese');
	await page.locator('a.cmd.active').nth(2).click();
	await expect(page).toHaveURL(/#drittes$/);

	await page.locator('#drittes a.path-step').click();
	await expect(page).toHaveURL(/\/katechese\/drittes-gebot$/);
	await expect(page.locator('h1')).toBeVisible();
	// A single part: no step list, no next.
	await expect(page.locator('nav.series .series-steps')).toHaveCount(0);
	await expect(page.locator('nav.series a.pn')).toHaveCount(0);
});

test('every part of a series is reachable from its navigation', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/erstes-gebot');
	const steps = page.locator('nav.series .series-steps a');
	await expect(steps).toHaveCount(3);

	await steps.nth(2).click();
	await expect(page).toHaveURL(/\/katechese\/geluebde-und-suenden$/);
	await expect(page.locator('nav.series .series-steps a.active')).toContainText('Gelübde');
});

test('bible references open a peek on a catechesis page', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/einfuehrung');
	await page.locator('button.ref').first().click();
	// Auf schmalen Viewports erscheint statt des Peeks das Bottom-Sheet.
	await expect(page.locator('.peek, .sheet').first()).toBeVisible();
});

test('the retired ten-commandments url is gone', async ({ page }) => {
	const response = await page.goto('/glaube/katechese/zehn-gebote');
	expect(response?.status()).toBe(404);
});

test('the catechism strip scrubs through the numbers and opens the one chosen', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/kkk');
	const strip = page.getByRole('slider', { name: /Katechismus von Nr\. 1 bis 2865/ });
	await expect(strip).toBeVisible();

	// Keys walk it: End is the last paragraph, Page Up the start of its section.
	await strip.focus();
	await strip.press('End');
	await expect(strip).toHaveAttribute('aria-valuenow', '2865');
	await expect(strip).toHaveAttribute('aria-valuetext', /^2865 — Das christliche Gebet/);
	await strip.press('PageUp');
	const start = Number(await strip.getAttribute('aria-valuenow'));
	expect(start).toBeLessThan(2865);

	await strip.press('Enter');
	await expect(page).toHaveURL(new RegExp(`/glaube/katechese/kkk/p4[^/#]*#n${start}$`));
});

test('a legend on the strip opens its Part in the contents', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/kkk');
	const part = page.locator('details#teil-p3');
	await expect(part).not.toHaveAttribute('open', '');

	await page.getByRole('link', { name: 'Das Leben in Christus' }).first().click();
	await expect(part).toHaveAttribute('open', '');
	// One Part at a time: opening another closes it.
	await page.locator('details#teil-p1 > summary').click();
	await expect(page.locator('details#teil-p1')).toHaveAttribute('open', '');
	await expect(part).not.toHaveAttribute('open', '');
});

test('an entry in the contents leads into the reader', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/kkk');
	await page.locator('details#teil-p3 > summary').click();
	await page.locator('details#teil-p3').getByRole('link', { name: /Das Gewissen/ }).click();
	await expect(page).toHaveURL(/\/glaube\/katechese\/kkk\/p3s1c1a6$/);
});
