import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isStoredRecipeData, mayChangeRecipes, RECIPE_PAGES } from '#lib/offline/recipeData.ts';

describe('isStoredRecipeData', () => {
	it.each([
		['/rezepte/schokokuchen/__data.json', true],
		['/recipes/chocolate-cake/__data.json', true],
		['/rezepte/category/Fr%C3%BChst%C3%BCck/__data.json', true],
		['/recipes/tag/vegan/__data.json', true],
		['/rezepte/icon/%F0%9F%8D%AB/__data.json', true],
		['/rezepte/season/__data.json', true],
		// Per-user or online-only pages have no copy in IndexedDB
		['/rezepte/favorites/__data.json', false],
		['/rezepte/search/__data.json', false],
		['/rezepte/edit/schokokuchen/__data.json', false],
		['/rezepte/__data.json', false],
		['/rezepte/schokokuchen', false],
		['/glaube/gebete/__data.json', false],
		['/fitness/stats/__data.json', false]
	])('%s → %s', (path, expected) => expect(isStoredRecipeData(path)).toBe(expected));

	// A page missing from the list would be taken for a recipe and get an
	// "offline" answer its load function doesn't understand.
	it('knows every page next to [name]', () => {
		const dirs = readdirSync('src/routes/[recipeLang=recipeLang]', { withFileTypes: true })
			.filter((d) => d.isDirectory() && !d.name.startsWith('['))
			.map((d) => d.name);
		expect([...RECIPE_PAGES].sort()).toEqual(dirs.sort());
	});
});

describe('mayChangeRecipes', () => {
	it.each([
		['POST', '/rezepte/edit/schokokuchen', '', true],
		['POST', '/rezepte/add', '', true],
		['POST', '/rezepte/admin/nutrition/review/x', '', true],
		['POST', '/api/rezepte/delete', '', true],
		['POST', '/api/recipes/nutrition/generate/x', '', true],
		['PATCH', '/api/rezepte/something-new', '', true],
		['GET', '/rezepte/edit/schokokuchen', '', false],
		['POST', '/api/rezepte/offline-db', '', false],
		['DELETE', '/api/rezepte/favorites', '', false],
		['POST', '/rezepte/schokokuchen', '?/toggleFavorite', false],
		['POST', '/rezepte/schokokuchen', '?/swapYeast', false],
		['POST', '/api/fitness/sessions', '', false]
	])('%s %s%s → %s', (method, path, search, expected) =>
		expect(mayChangeRecipes(method, path, search)).toBe(expected)
	);
});
