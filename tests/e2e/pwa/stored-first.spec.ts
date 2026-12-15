import type { Page } from '@playwright/test';
import { storageStateFor } from '../helpers/auth';
import { asInstalledApp, expect, openWithWorker, test } from '../helpers/pwa';
import { recipeDoc, withRecipes } from '../helpers/recipeDb';

// The installed app, online: recipe pages show what is on the device at once and
// catch up with the server afterwards.

test.use({ storageState: storageStateFor('recipes') });
test.setTimeout(240_000);

const tag = (slug: string) => `tag-${slug.replaceAll('_', '-')}`;
const fixture = (slug: string, step: string) => {
	const doc = recipeDoc(slug, step, { tags: [tag(slug)] });
	doc.translations.en.tags = [tag(slug)];
	return doc;
};

/** Start the app, let the first sync finish, and end up on a listing with the recipe. */
async function syncedAndListed(page: Page, slug: string, { clock = false } = {}) {
	if (clock) await page.clock.install();
	await asInstalledApp(page, 'ios', { autoSync: true });
	await openWithWorker(page);
	await expect
		.poll(() => page.evaluate(async () => !!(await (await caches.open('cache-pages-v1')).match('/__full-sync'))), { timeout: 90_000 })
		.toBe(true);
	await list(page, slug);
}
async function list(page: Page, slug: string) {
	await page.goto(`/rezepte/tag/${tag(slug)}`);
	await expect(card(page, slug)).toBeVisible();
}
/** A listing's link to the recipe; not the edit button of the recipe page, whose
 *  address ends the same. */
const card = (page: Page, slug: string) => page.locator('main').locator(`a[href="/rezepte/${slug}"]`).first();

/** Resolves with the next check for changed recipes, once it is answered. */
const nextCheck = (page: Page) =>
	page.waitForResponse((r) => r.url().endsWith('/api/rezepte/offline-db') && r.request().method() === 'POST');

async function withFixture(name: string, run: (slug: string, id: unknown) => Promise<void>) {
	const slug = `e2e_stored_${name}_${Date.now()}`;
	const doc = fixture(slug, 'Erste Fassung.');
	await withRecipes((recipes) => recipes.insertOne(doc));
	try {
		await run(slug, doc._id);
	} finally {
		await withRecipes((recipes) => recipes.deleteOne({ _id: doc._id }));
	}
}
const setStep = (id: unknown, step: string) =>
	withRecipes((recipes) =>
		recipes.updateOne({ _id: id as never }, { $set: { 'instructions.0.steps.0': step, updatedAt: new Date() } })
	);

test('shows the stored recipe without waiting, then the new version by itself', async ({ page, context }) => {
	await withFixture('update', async (slug, id) => {
		await syncedAndListed(page, slug, { clock: true });
		await setStep(id, 'Zweite Fassung.');

		// The server is up but answers the check only when told to.
		let answer = () => {};
		const held = new Promise<void>((resolve) => (answer = resolve));
		await context.route('**/api/rezepte/offline-db', async (route) => {
			await held;
			await route.continue();
		});
		await page.clock.fastForward('02:00'); // the last check was a moment ago otherwise
		await card(page, slug).click();
		await expect(page.getByText('Erste Fassung.')).toBeVisible();

		answer();
		await expect(page.getByText('Zweite Fassung.')).toBeVisible();
		await expect(page.getByText('Erste Fassung.')).toBeHidden();
	});
});

test('after saving an edit the old version never comes back', async ({ page }) => {
	await withFixture('edit', async (slug) => {
		await syncedAndListed(page, slug);
		await card(page, slug).click();
		await expect(page.getByText('Erste Fassung.')).toBeVisible();

		await page.goto(`/rezepte/edit/${slug}`);
		await expect(page.locator('html[data-hydrated]')).toBeAttached();
		const name = `Umbenannt ${Date.now()}`;
		await page.locator('input[aria-label="Rezeptname"]').fill(name);
		const checked = nextCheck(page);
		await page.locator('button[aria-label="Rezept speichern"]').click();
		await page.waitForURL(new RegExp(`/rezepte/${slug}$`), { timeout: 20_000 });
		await expect(page.getByRole('heading', { level: 1 })).toContainText(name);

		// By then from the device again, and through a listing.
		await checked;
		await page.locator(`a[href$="/tag/${tag(slug)}"]`).first().click();
		await expect(page.getByText(name).first()).toBeVisible();
		await card(page, slug).click();
		await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
	});
});

test('a favourite is remembered without asking the server', async ({ page }) => {
	await withFixture('herz', async (slug) => {
		await syncedAndListed(page, slug);
		await card(page, slug).click();
		await page.getByRole('button', { name: 'Als Favorit speichern' }).click();
		await expect(page.getByRole('button', { name: 'Favorit entfernen' })).toBeVisible();

		await page.locator(`a[href$="/tag/${tag(slug)}"]`).first().click();
		await card(page, slug).click();
		await expect(page.getByText('Erste Fassung.')).toBeVisible();
		await page.getByRole('button', { name: 'Favorit entfernen' }).click();
		await expect(page.getByRole('button', { name: 'Als Favorit speichern' })).toBeVisible();
	});
});

test('a recipe the device does not have yet comes from the server', async ({ page }) => {
	await withFixture('alt', async (slug) => {
		await syncedAndListed(page, slug);
		await withFixture('neu', async (fresh) => {
			const follow = (path: string) =>
				page.evaluate((href) => {
					const a = Object.assign(document.createElement('a'), { href, textContent: 'x' });
					document.body.append(a);
					a.click();
				}, path);
			await follow(`/rezepte/${fresh}`);
			await expect(page.getByRole('heading', { level: 1 })).toContainText(fresh);
			await expect(page.getByText('Erste Fassung.')).toBeVisible();
			await follow('/rezepte/e2e_gibt_es_nicht');
			await expect(page.getByText('404').first()).toBeVisible();
		});
	});
});
