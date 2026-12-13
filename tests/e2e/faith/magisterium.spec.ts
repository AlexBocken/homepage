import { test, expect } from '@playwright/test';
import { ANONYMOUS } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

test.use({ storageState: ANONYMOUS });

test('the index leads into a document', async ({ page }) => {
	await gotoHydrated(page, '/glaube/lehrschreiben');
	await page.getByRole('link', { name: 'Centesimus annus' }).click();
	await expect(page).toHaveURL(/\/glaube\/lehrschreiben\/centesimus-annus$/);
	await expect(page.locator('#a24')).not.toBeEmpty();
});

// The Catechism's own front page is where a reader finds the bodies it cites;
// the council and the Code have stood there since they were imported.
test('the Catechism offers the documents it cites', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/kkk');
	await page.getByRole('link', { name: 'Lehrschreiben', exact: true }).click();
	await expect(page).toHaveURL(/\/glaube\/lehrschreiben$/);
	await expect(page.getByRole('link', { name: 'Centesimus annus' })).toBeVisible();
});

test('switching language keeps the document, and translates the section', async ({ page }) => {
	await gotoHydrated(page, '/glaube/lehrschreiben/centesimus-annus');
	// "lehrschreiben" is German alone; under /faith the section is "magisterium",
	// and a path that kept the German slug would be a 404.
	await expect(page.locator('a[href="/faith/magisterium/centesimus-annus"]')).toHaveCount(1);
	await expect(page.locator('a[href="/fides/magisterium/centesimus-annus"]')).toHaveCount(1);
});

test('an article number is an address into the document', async ({ page }) => {
	await gotoHydrated(page, '/glaube/lehrschreiben/centesimus-annus/24');
	await expect(page).toHaveURL(/\/glaube\/lehrschreiben\/centesimus-annus\?r=24-24#a24$/);
	await expect(page.locator('#a24')).toBeVisible();
});

test('a run of articles is marked where it was asked for', async ({ page }) => {
	await gotoHydrated(page, '/glaube/lehrschreiben/redemptor-hominis/18-21');
	await expect(page).toHaveURL(/\/glaube\/lehrschreiben\/redemptor-hominis\?r=18-21#a18$/);
	await expect(page.locator('.text.marked')).toHaveCount(4);
});

// vatican.va publishes Leo XIII in English and Latin and not in German. The
// page has to say so rather than hand a German reader English without a word.
test('a document with no German says which language it is showing', async ({ page }) => {
	await gotoHydrated(page, '/glaube/lehrschreiben/rerum-novarum');
	await expect(page.locator('.notice')).toContainText('nicht auf Deutsch');
	await expect(page.locator('#a1')).toContainText('revolutionary change');
});

// The older Latin texts are the acta as they were set: readable, and with no
// article numbers in them at all.
test('an edition with no article numbers is read as what it is', async ({ page }) => {
	await gotoHydrated(page, '/fides/magisterium/rerum-novarum');
	await expect(page.locator('.notice')).toContainText('sine numeris articulorum');
	// The acta as set: the heading lines first, the incipit under them.
	await expect(page.locator('#a1')).toContainText('Leonis Papae XIII');
	await expect(page.getByText(/Rerum novarum\s+semel excitata/)).toBeVisible();
	// No number is set in the margin that the edition never printed.
	await expect(page.locator('#a1 .n')).toHaveCount(0);
});

test('a citation of an article is answered by an edition that has articles', async ({ page }) => {
	// Latin Rerum novarum has no article 32 — its thirty-second paragraph is
	// not the same thing — so the English answers, and the page says why.
	await gotoHydrated(page, '/fides/magisterium/rerum-novarum/32');
	await expect(page).toHaveURL(/\/fides\/magisterium\/rerum-novarum\?r=32-32#a32$/);
	await expect(page.locator('#a32')).toContainText('By the State');
	await expect(page.locator('.notice')).toContainText('sine numeris articulorum');
});

test('the Catechism links and peeks its papal citations', async ({ page }) => {
	await gotoHydrated(page, '/glaube/katechese/kkk/426');
	const citation = page.locator('a.dref[data-magisterium]').first();
	await expect(citation).toHaveAttribute('href', /\/glaube\/lehrschreiben\/[a-z-]+#a\d+$/);
	await citation.scrollIntoViewIfNeeded();
	await citation.hover();
	await expect(page.locator('.peek')).toBeVisible();
	await expect(page.locator('.peek')).not.toBeEmpty();
});

test('all three language slugs read the same article', async ({ page }) => {
	for (const [path, word] of [
		['/glaube/lehrschreiben/humanae-vitae', 'Leben'],
		['/faith/magisterium/humanae-vitae', 'life'],
		['/fides/magisterium/humanae-vitae', 'vitae']
	]) {
		await gotoHydrated(page, path);
		await expect(page.locator('#a1')).toContainText(word);
	}
});
