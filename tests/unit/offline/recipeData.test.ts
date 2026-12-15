import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isStoredRecipeData, RECIPE_PAGES } from '#lib/offline/recipeData.ts';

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
