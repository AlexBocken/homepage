import { type RequestHandler, error } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { requireGroup } from '#lib/server/middleware/auth.ts';

export const GET: RequestHandler = async ({ locals }) => {
	await requireGroup(locals, 'rezepte_users');

	await dbConnect();

	try {
		// Find recipes without approved English translation
		const untranslated = await Recipe.find({
			$or: [
				{ 'translations.en': { $exists: false } },
				{ 'translations.en.translationStatus': { $ne: 'approved' } }
			]
		}, 'name short_name category icon description tags seasonRanges dateModified translations.en.translationStatus')
		.sort({ dateModified: 1 }) // Oldest first - highest priority
		.lean();

		// Transform to include translationStatus at top level for easier UI handling
		const result = untranslated.map(recipe => ({
			_id: recipe._id,
			name: recipe.name,
			short_name: recipe.short_name,
			category: recipe.category,
			icon: recipe.icon,
			description: recipe.description,
			tags: recipe.tags || [],
			seasonRanges: recipe.seasonRanges || [],
			dateModified: recipe.dateModified,
			translationStatus: recipe.translations?.en?.translationStatus || undefined
		}));

		return Response.json(result);
	} catch (e) {
		console.error('Error fetching untranslated recipes:', e);
		throw error(500, 'Fehler beim Laden der unübersetzten Rezepte');
	}
};
