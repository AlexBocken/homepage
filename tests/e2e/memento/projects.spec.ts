import { test, expect } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// Projects round-trip: create a project (client company created inline, topics
// as chips), put a person on it from the contact form, find them by client +
// topic, check the project and company pages, then delete everything.

test.use({ storageState: storageStateFor('memento') });
test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const project = `Identity Programme ${stamp}`;
const client = `Rail Client ${stamp}`;
const topic = `iam${stamp}`;
const given = `Lena${stamp}`;
const fullName = `${given} Brunner`;
let projectPath = '';

test('create a project with a new client and topics', async ({ page }) => {
	await gotoHydrated(page, '/memento/projects');
	await page.getByRole('button', { name: /Neues Projekt|New project/ }).click();
	await page.locator('#project-name').fill(project);
	await page.locator('#project-client').fill(client);
	await page.locator('#project-topics').fill(topic);
	await page.locator('#project-topics').press('Enter');
	await page.locator('#project-topics').fill('sailpoint');
	await page.locator('#project-topics').press('Enter');
	await page.locator('.project-form button[type=submit]').click();

	await page.waitForURL(/\/memento\/projects\/[a-z0-9-]+-[a-f0-9]{8}$/);
	projectPath = new URL(page.url()).pathname;
	await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();
	await expect(page.getByRole('link', { name: client })).toBeVisible();
	await expect(page.getByRole('link', { name: topic })).toBeVisible();
});

test('put a person on the project and find them by client and topic', async ({ page }) => {
	await gotoHydrated(page, '/memento/new');
	await page.locator('#given').fill(given);
	await page.locator('#family').fill('Brunner');
	await page.getByRole('button', { name: /Projekt hinzufügen|Add project/ }).click();
	await page.locator('#project-0').fill(project);
	await page.locator('#project-0').press('Enter');
	await page.locator('.project-role').fill('Programme lead');
	await page.locator('.project-side').getByRole('button', { name: /Mein Team|My team/ }).click();
	await page.getByRole('button', { name: /^(Erstellen|Create)$/ }).click();
	await page.waitForURL(/\/memento\/c\/[a-z0-9-]+-[a-f0-9]{8}$/);
	await expect(page.getByRole('link', { name: project })).toBeVisible();

	// Free text across client and topic
	await gotoHydrated(page, `/memento?q=${encodeURIComponent(`${client} ${topic}`)}`);
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	// Topic facet, and side must hold on the same project
	await gotoHydrated(page, `/memento?topic=${topic}&side=firm`);
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	await gotoHydrated(page, `/memento?topic=${topic}&side=client`);
	await expect(page.getByRole('link', { name: fullName })).toHaveCount(0);
});

test('project and company pages show the team, then clean up', async ({ page }) => {
	await gotoHydrated(page, projectPath);
	await expect(page.getByRole('heading', { name: /Unser Team|Our team/ })).toBeVisible();
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();

	// Manage people from the project itself: remove her, then add her back as client side.
	await page.getByRole('button', { name: /Bearbeiten|Edit/ }).click();
	await page.getByRole('button', { name: new RegExp(`(Entfernen|Remove) ${fullName}`) }).click();
	await page.locator('.project-form button[type=submit]').click();
	await expect(page.getByRole('link', { name: fullName })).toHaveCount(0);
	await page.getByRole('button', { name: /Bearbeiten|Edit/ }).click();
	await page.locator('#project-members').fill(given);
	await page.locator('#project-members').press('Enter');
	await page.getByRole('group', { name: new RegExp(`(Seite|Side) ${fullName}`) }).getByRole('button', { name: /Kunde|Client/ }).click();
	await page.locator('.project-form button[type=submit]').click();
	await expect(page.getByRole('heading', { name: /Auf Kundenseite|Client side/ })).toBeVisible();
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();

	await page.getByRole('link', { name: client }).click();
	await page.waitForURL(/\/memento\/companies\//);
	const companyPath = new URL(page.url()).pathname;
	await expect(page.getByRole('link', { name: project })).toBeVisible();

	// Delete the project: the person stays, without the membership
	await gotoHydrated(page, projectPath);
	await page.getByRole('button', { name: /^(Löschen|Delete)$/ }).click();
	await page.locator('button.confirm-btn.confirm').click();
	await page.waitForURL(/\/memento\/projects$/);
	await expect(page.getByRole('link', { name: project })).toHaveCount(0);

	// Delete the person and the client company
	await gotoHydrated(page, `/memento?q=${given}`);
	await page.getByRole('link', { name: fullName }).click();
	await page.waitForURL(/\/memento\/c\//);
	await expect(page.getByRole('link', { name: project })).toHaveCount(0);
	await page.getByRole('button', { name: /^(Löschen|Delete)$/ }).click();
	await page.locator('button.confirm-btn.confirm').click();
	await page.waitForURL(/\/memento$/);
	await gotoHydrated(page, companyPath);
	await page.getByRole('button', { name: /^(Löschen|Delete)$/ }).click();
	await page.locator('button.confirm-btn.confirm').click();
	await page.waitForURL(/\/memento$/);
});
