import { expect } from '@playwright/test';
import { test } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// Org charts: set reporting lines in the chart, add a placeholder by name,
// see the tree, the contact's reporting view and the query fields; clean up.

test.use({ storageState: storageStateFor('memento') });
test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const company = `Org Co ${stamp}`;
const ids: Record<string, string> = {};
let companyId = '';

test.beforeAll(async ({ request }) => {
	const mk = async (given: string, role: string) => {
		const res = await request.post('/api/memento/contacts', {
			data: { name: { given, family: `Org${stamp}` }, employment: [{ companyName: company, role }] }
		});
		expect(res.status()).toBe(201);
		const c = await res.json();
		companyId = c.employment[0].companyId;
		return c._id;
	};
	ids.head = await mk('Hanna', 'Head of IAM');
	ids.po = await mk('Paul', 'Product Owner');
	ids.eng = await mk('Erik', 'Engineer');
});

test.afterAll(async ({ request }) => {
	const idx = await (await request.get('/api/memento/index')).json();
	// Only this file's people: another spec can have started in the same
	// millisecond and use the same stamp.
	const mine = (x: { name: { given: string; family: string } }) =>
		x.name.family === `Org${stamp}` || `${x.name.given} ${x.name.family}`.startsWith(`Clara ${stamp}`);
	for (const c of idx.contacts.filter(mine))
		await request.delete(`/api/memento/contacts/${c._id}`);
	await request.delete(`/api/memento/companies/${companyId}`);
});

test('set lines in the chart, with a placeholder manager', async ({ page }) => {
	await gotoHydrated(page, `/memento/companies/${companyId}`);
	await page.getByRole('button', { name: /Linien bearbeiten|Edit lines/ }).click();

	// Paul and Erik report to Hanna.
	for (const who of ['Paul', 'Erik']) {
		await page.locator('.org .card', { hasText: who }).click();
		await page.locator('#org-reports').fill('Hanna');
		await page.locator('#org-reports').press('Enter');
		await page.locator('.panel button', { hasText: /^(Speichern|Save)$/ }).click();
		await expect(page.locator('.tree li li .card', { hasText: who })).toBeVisible();
	}
	// Hanna reports to someone not met yet: a placeholder by name.
	await page.locator('.org .card', { hasText: 'Hanna' }).click();
	await page.locator('#org-reports').fill(`Clara ${stamp} CIO`);
	await page.locator('#org-reports').press('Enter');
	await page.getByRole('button', { name: /VP \/ Head/ }).click();
	await page.locator('.panel button', { hasText: /^(Speichern|Save)$/ }).click();
	await expect(page.locator('.tree > ul > li > .card', { hasText: `Clara ${stamp}` })).toBeVisible();
	await expect(page.locator('.card.stub', { hasText: `Clara ${stamp}` })).toBeVisible();
	await page.getByRole('button', { name: /^(Fertig|Done)$/ }).click();
});

test('reporting view and query fields', async ({ page }) => {
	await gotoHydrated(page, `/memento/c/${ids.po}`);
	const rep = page.locator('section.block', { hasText: /Berichtslinie|Reporting/ });
	// Exactly: the chart next to it links to her too, with her role in the name.
	await expect(rep.getByRole('link', { name: `Hanna Org${stamp}`, exact: true })).toBeVisible();
	await expect(rep.getByRole('link', { name: /Erik/ })).toBeVisible(); // peer

	await gotoHydrated(page, `/memento?q=${encodeURIComponent(`reports:hanna peer:erik`)}`);
	await expect(page.getByRole('link', { name: `Paul Org${stamp}` })).toBeVisible();
	await gotoHydrated(page, `/memento?q=${encodeURIComponent(`under:clara is:stub`)}`);
	await expect(page.getByRole('link', { name: `Paul Org${stamp}` })).toHaveCount(0);
	await gotoHydrated(page, `/memento?q=${encodeURIComponent(`under:clara`)}`);
	await expect(page.getByRole('link', { name: `Erik Org${stamp}` })).toBeVisible();
});
