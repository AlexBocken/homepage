import { expect, type APIRequestContext } from '@playwright/test';
import { test } from '../helpers/api';
import { newId, recipeDoc, withRecipes } from '../helpers/recipeDb';

// POST /api/rezepte/offline-db: the installed app says which recipes it has and
// gets the rest. Other specs edit recipes at the same time, so these look at
// their own fixtures and never at exact totals.

type Changes = {
	brief: { _id: string }[];
	full: { _id: string; instructions: unknown }[];
	removed: string[];
	hashes: Record<string, [string, string]>;
};

async function changesSince(request: APIRequestContext, known: Changes['hashes']): Promise<Changes> {
	const res = await request.post('/api/rezepte/offline-db', { data: { known } });
	expect(res.status()).toBe(200);
	return res.json();
}
const ids = (rows: { _id: string }[]) => rows.map((r) => r._id);

test('sends everything once, then only what changed', async ({ request }) => {
	const slug = `e2e_sync_${Date.now()}`;
	const base = recipeDoc(`${slug}_basis`, 'Basis v1.', { isBaseRecipe: true });
	const user = recipeDoc(slug, 'Eigener Schritt.', {
		instructions: [{ type: 'reference', baseRecipeRef: base._id, includeInstructions: true, stepsBefore: [], stepsAfter: [] }]
	});
	const other = recipeDoc(`${slug}_unbeteiligt`, 'Unverändert.');
	const [baseId, userId, otherId] = [base, user, other].map((d) => String(d._id));
	await withRecipes(async (recipes) => {
		try {
			await recipes.insertMany([base, user, other]);
			const first = await changesSince(request, {});
			expect(ids(first.full)).toEqual(expect.arrayContaining([baseId, userId, otherId]));
			expect(first.full).toHaveLength(Object.keys(first.hashes).length);
			expect(first.brief).toHaveLength(first.full.length);

			// Editing the base changes the recipe built on it as well.
			await recipes.updateOne({ _id: base._id }, { $set: { 'instructions.0.steps.0': 'Basis v2.', updatedAt: new Date() } });
			const second = await changesSince(request, first.hashes);
			expect(ids(second.full)).toEqual(expect.arrayContaining([baseId, userId]));
			expect(ids(second.full)).not.toContain(otherId);
			expect(second.full.length).toBeLessThan(first.full.length / 2);
			expect(JSON.stringify(second.full.find((r) => r._id === userId)!.instructions)).toContain('Basis v2.');

			const third = await changesSince(request, second.hashes);
			expect(ids(third.full)).not.toEqual(expect.arrayContaining([baseId]));
			expect(third.removed).not.toContain(baseId);

			await recipes.deleteOne({ _id: other._id });
			const fourth = await changesSince(request, third.hashes);
			expect(fourth.removed).toContain(otherId);
			expect(fourth.hashes[otherId]).toBeUndefined();
		} finally {
			await recipes.deleteMany({ _id: { $in: [base._id, user._id, other._id] } });
		}
	});
});

test('still answers apps that ask for the whole collection, and refuses nonsense', async ({ request }) => {
	const all = await (await request.get('/api/rezepte/offline-db')).json();
	expect(all.brief.length).toBeGreaterThan(0);
	expect(all.full.length).toBe(all.brief.length);
	expect((await request.post('/api/rezepte/offline-db', { data: { known: [] } })).status()).toBe(400);
	expect((await request.post('/api/rezepte/offline-db', { data: {} })).status()).toBe(400);
	// An id the server never had is reported as gone, not an error.
	const unknown = String(newId());
	const res = await request.post('/api/rezepte/offline-db', { data: { known: { [unknown]: ['a', 'b'] } } });
	expect((await res.json()).removed).toContain(unknown);
});

test('a synced recipe has everything the online page gets', async ({ request }) => {
	const all = await (await request.get('/api/rezepte/offline-db')).json();
	const online = await (await request.get('/api/rezepte/items/e2e_pwa_kuchen')).json();
	const stored = all.full.find((r: { _id: string }) => r._id === online._id);
	// Only these may be missing: caches for listings and Mongo's own counter.
	const missing = Object.keys(online).filter((k) => JSON.stringify(stored[k]) !== JSON.stringify(online[k]));
	expect(missing.filter((k) => !['cachedPer100g', 'cachedTotalGrams', '__v'].includes(k))).toEqual([]);
});
