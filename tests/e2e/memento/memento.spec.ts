import { expect } from '@playwright/test';
import { test } from '../helpers/api';
import { storageStateFor } from '../helpers/auth';
import { gotoHydrated } from '../helpers/nav';

// Memento round-trip through the UI: create a contact (company created inline),
// log an event, find them again by a misspelled name and by appearance, open
// the company page, then delete everything. Keyed on ids / aria-labels.

test.use({ storageState: storageStateFor('memento') });
test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const given = `Stephanie${stamp}`;
const family = 'Müller';
const company = `Wine Startup ${stamp}`;
const fullName = `${given} ${family}`;

test('homepage card shows for memento_users', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('a[href="/memento"]')).toBeVisible();
});

test('the corner + adds: a person on /memento, inline forms on the lists', async ({ page }) => {
	await gotoHydrated(page, '/memento');
	// The +, not the same link on the empty page (there if no other spec added anyone).
	await page.locator('a.action_button[href="/memento/new"]').click();
	await page.waitForURL(/\/memento\/new$/);
	for (const [path, name, field] of [
		['/memento/companies', /Neue Firma|New company/, '#new-company-name'],
		['/memento/projects', /Neues Projekt|New project/, '#project-name']
	] as const) {
		await gotoHydrated(page, path);
		await page.getByRole('button', { name }).click();
		await expect(page.locator(field)).toBeFocused();
		// The + hides while its form is open.
		await expect(page.getByRole('button', { name })).toHaveCount(0);
	}
});

test('create → event → search → company → delete', async ({ page }) => {
	await gotoHydrated(page, '/memento/new');
	await page.locator('#given').fill(given);
	await page.locator('#family').fill(family);
	await page.locator('#tags').fill(`e2e-${stamp}, investor`);
	await page.locator('#recognise').fill('tall, red glasses, green scarf');
	await page.getByRole('button', { name: /Stelle hinzufügen|Add job/ }).click();
	// A company that doesn't exist yet: typed, it becomes a new one on save.
	await page.locator('#job-0-company').fill(company);
	await page.locator('#job-0-company').press('Enter');
	await page.locator('.job-role').fill('Founder');
	await page.locator('#met-place').fill('Lisbon');
	await page.getByRole('button', { name: /^(Erstellen|Create)$/ }).click();

	await page.waitForURL(/\/memento\/c\/[a-z0-9-]+-[a-f0-9]{8}$/);
	await expect(page.getByRole('heading', { level: 1, name: fullName })).toBeVisible();
	await expect(page.getByRole('link', { name: company })).toBeVisible();

	// Log an event
	await page.getByRole('button', { name: /Erlebnis hinzufügen|Add event/ }).click();
	await page.locator('#event-title').fill(`Natural wine dinner ${stamp}`);
	await page.locator('#event-type').selectOption('meal');
	await page.locator('.event-editor button[type=submit]').click();
	await expect(page.getByText(`Natural wine dinner ${stamp}`).first()).toBeVisible();

	// Fuzzy name search (diacritics + typo) and appearance search
	await gotoHydrated(page, `/memento?q=${encodeURIComponent(`${given.replace('ph', 'f')} muller`)}`);
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	// Appearance is searchable; every query word must match.
	await gotoHydrated(page, `/memento?q=${encodeURIComponent('green scarf')}&tags=e2e-${stamp}`);
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	await gotoHydrated(page, `/memento?q=${encodeURIComponent('purple hat')}&tags=e2e-${stamp}`);
	await expect(page.getByRole('link', { name: fullName })).toHaveCount(0);
});

test('facets filter by tag and event type', async ({ page }) => {
	await gotoHydrated(page, `/memento?tags=e2e-${stamp}&type=meal`);
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	await gotoHydrated(page, `/memento?tags=e2e-${stamp}&type=call`);
	await expect(page.getByRole('link', { name: fullName })).toHaveCount(0);
});

test('query language: fields, tags, exclusion, autocomplete', async ({ page }) => {
	const q = (query: string) => `/memento?q=${encodeURIComponent(query)}`;
	await gotoHydrated(page, q(`#e2e-${stamp} company:"${company}" looks:scarf`));
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	await gotoHydrated(page, q(`#e2e-${stamp} -#investor`));
	await expect(page.getByRole('link', { name: fullName })).toHaveCount(0);
	await gotoHydrated(page, q(`#e2e-${stamp} (type:call OR type:meal) when:${new Date().getFullYear()}`));
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();
	// An unknown field is reported and searched as text.
	await gotoHydrated(page, q(`colour:red #e2e-${stamp}`));
	await expect(page.getByRole('status')).toContainText('colour');

	// Autocomplete: a field, then a value from my own tags.
	await gotoHydrated(page, '/memento');
	const box = page.locator('#memento-q');
	await box.click();
	// Type all of it: other runs may have left e2e-* tags behind.
	await box.pressSequentially(`#e2e-${stamp}`);
	await expect(page.getByRole('option', { name: new RegExp(`#e2e-${stamp}`) })).toBeVisible();
	await box.press('Enter');
	await expect(box).toHaveValue(`#e2e-${stamp} `);
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();

	// The syntax help lists the fields.
	await page.getByRole('button', { name: /Suchsyntax|Search syntax/ }).click();
	await expect(page.locator('#memento-q-help')).toContainText('client');
});

test('events list, query and event page with edit', async ({ page }) => {
	const title = `Natural wine dinner ${stamp}`;
	await gotoHydrated(page, `/memento/events?q=${encodeURIComponent(`type:meal with:"${fullName}"`)}`);
	await page.getByRole('link', { name: title }).click();
	await page.waitForURL(/\/memento\/events\/[a-f0-9]{24}$/);
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(page.getByRole('link', { name: fullName })).toBeVisible();

	await page.getByRole('button', { name: /Bearbeiten|Edit/ }).click();
	await page.locator('#event-title').fill(`${title} (edited)`);
	await page.locator('#event-description').fill('**Natural** wine, see https://example.com');
	await page.locator('.event-editor button[type=submit]').click();
	await expect(page.getByRole('heading', { level: 1, name: `${title} (edited)` })).toBeVisible();
	// Notes render as Markdown.
	await expect(page.locator('.description strong', { hasText: 'Natural' })).toBeVisible();
	await expect(page.locator('.description a[href="https://example.com"]')).toBeVisible();

	// Event photos.
	const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
	await page.locator('#event-photo-input').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png });
	await expect(page.locator('.gallery img')).toHaveCount(1);

	// The contact's timeline deep-links here too.
	await page.getByRole('link', { name: fullName }).click();
	await page.waitForURL(/\/memento\/c\//);
	await page.getByRole('link', { name: `${title} (edited)` }).first().click();
	await page.waitForURL(/\/memento\/events\//);
});

test('follow-ups: add on the person, tick off, log as event', async ({ page }) => {
	await gotoHydrated(page, `/memento?q=${encodeURIComponent(given)}`);
	await page.getByRole('link', { name: fullName }).click();
	await page.waitForURL(/\/memento\/c\//);
	await page.getByRole('button', { name: /^\+ Follow-up$/ }).click();
	await page.locator('#followup-title').fill(`Send the deck ${stamp}`);
	await page.locator('.followup-form button[type=submit]').click();
	const row = page.locator('.followups li', { hasText: `Send the deck ${stamp}` });
	await expect(row).toBeVisible();
	await gotoHydrated(page, '/memento/upcoming');
	await expect(page.getByText(`Send the deck ${stamp}`)).toBeVisible();
	await page.locator('.followups li', { hasText: `Send the deck ${stamp}` }).locator('.tick').click();
	const logIt = page.getByRole('button', { name: /Festhalten|Log it/ });
	await logIt.click();
	// Gone once saved; leaving earlier would cancel the request.
	await expect(logIt).toHaveCount(0);
	await gotoHydrated(page, `/memento/events?q=${encodeURIComponent(`with:"${fullName}"`)}`);
	await expect(page.getByRole('link', { name: `Send the deck ${stamp}` })).toBeVisible();
});

test('coming up has a news section with views', async ({ page }) => {
	await gotoHydrated(page, '/memento/upcoming');
	const news = page.locator('section[aria-labelledby="news-h"]');
	await expect(news.getByRole('heading', { name: /^News/ })).toBeVisible();
	const pinned = news.getByRole('button', { name: /^(Pinned|Angeheftet)/ });
	await pinned.click();
	await expect(pinned).toHaveAttribute('aria-pressed', 'true');
	await news.getByRole('button', { name: /^(All|Alle)$/ }).click();
	await expect(news.locator('.news > li').or(news.locator('.empty')).first()).toBeVisible();
});

test('quick add from a LinkedIn link, and vCard', async ({ page, request }) => {
	const slug = `quick-person-${stamp}`;
	await gotoHydrated(page, '/memento/new');
	await page.locator('#quick-link').fill(`https://www.linkedin.com/in/${slug}`);
	await page.getByRole('button', { name: /Ausfüllen|Fill in/ }).click();
	await expect(page.locator('#given')).toHaveValue('Quick');
	await expect(page.locator('#family')).toHaveValue('Person');
	const created = page.waitForResponse((r) => r.url().endsWith('/api/memento/contacts') && r.request().method() === 'POST');
	await page.getByRole('button', { name: /^(Erstellen|Create)$/ }).click();
	const id = (await (await created).json())._id;
	await page.waitForURL(/\/memento\/c\/[a-z0-9-]+-[a-f0-9]{8}$/);
	const path = new URL(page.url()).pathname;
	// Same link again opens the existing person.
	await gotoHydrated(page, `/memento/new?linkedin=${encodeURIComponent(`https://www.linkedin.com/in/${slug}`)}`);
	await page.waitForURL(new RegExp(`${path}\\?already=1$`));
	// vCard of one person.
	const v = await (await request.get(`/api/memento/contacts/${id}/vcard`)).text();
	expect(v).toContain('FN:Quick Person');
	expect(v).toContain(`URL;TYPE=LinkedIn:https://www.linkedin.com/in/${slug}`);
	expect((await request.delete(`/api/memento/contacts/${id}`)).ok()).toBe(true);
});

test('companies and projects lists speak the query language', async ({ page }) => {
	await gotoHydrated(page, `/memento/companies?q=${encodeURIComponent(`people:"${fullName}"`)}`);
	await expect(page.getByRole('link', { name: new RegExp(company) })).toBeVisible();
	await gotoHydrated(page, `/memento/companies?q=${encodeURIComponent(`people:"${fullName}" -has:people`)}`);
	await expect(page.getByRole('link', { name: new RegExp(company) })).toHaveCount(0);
});

test('company page lists the person, then clean up', async ({ page }) => {
	await gotoHydrated(page, `/memento?tags=e2e-${stamp}`);
	await page.getByRole('link', { name: fullName }).click();
	await page.waitForURL(/\/memento\/c\//);
	// The companies list finds it, and opens its page.
	await gotoHydrated(page, '/memento/companies');
	await page.locator('#memento-q').fill(`name:"${company}"`);
	await page.getByRole('link', { name: new RegExp(company) }).click();
	await page.waitForURL(/\/memento\/companies\/[a-z0-9-]+-[a-f0-9]{8}$/);
	await expect(page.getByRole('heading', { level: 1, name: company })).toBeVisible();
	// Her card under people; the org chart and the timeline link to her as well.
	const person = page.locator('a.print').and(page.getByLabel(fullName, { exact: true }));
	await expect(person).toBeVisible();
	const companyUrl = page.url();

	// Delete the contact
	await person.click();
	await page.waitForURL(/\/memento\/c\//);
	await page.getByRole('button', { name: /^(Löschen|Delete)$/ }).click();
	await page.locator('button.confirm-btn.confirm').click();
	await page.waitForURL(/\/memento$/);

	// Delete the company
	await gotoHydrated(page, new URL(companyUrl).pathname);
	await page.getByRole('button', { name: /^(Löschen|Delete)$/ }).click();
	await page.locator('button.confirm-btn.confirm').click();
	await page.waitForURL(/\/memento$/);
	await gotoHydrated(page, `/memento?tags=e2e-${stamp}`);
	await expect(page.getByRole('link', { name: fullName })).toHaveCount(0);
});

test('homepage card is hidden without the group', async ({ browser }) => {
	const ctx = await browser.newContext({ storageState: storageStateFor('recipes') });
	const page = await ctx.newPage();
	await page.goto('/');
	await expect(page.locator('a[href="/memento"]')).toHaveCount(0);
	await ctx.close();
});
