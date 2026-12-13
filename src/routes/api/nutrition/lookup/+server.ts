import { type RequestHandler } from '@sveltejs/kit';
import { NUTRITION_DB } from '#lib/data/nutritionDb.ts';
import { BLS_DB } from '#lib/data/blsDb.ts';
import { Recipe } from '#models/Recipe.ts';
import { OpenFoodFact } from '#models/OpenFoodFact.ts';
import { CustomMeal } from '#models/CustomMeal.ts';
import { dbConnect } from '#utils/db.ts';
import { computePer100g } from '#lib/server/recipePer100g.ts';
import { resolveReferences } from '#lib/server/recipeReferences.ts';
import { offPortions } from '#lib/server/offPortions.ts';
import { fetchFromOffApi, cacheOffProduct } from '#lib/server/offLookup.ts';
import { offPer100gToAppUnits } from '#lib/fitness/offUnits.ts';
import { resolveMeal } from '#lib/server/foodLogComponents.ts';
import { customMealPortions } from '#lib/fitness/portions.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { isObjectIdString } from '#lib/server/foodLogComponents.ts';

export const GET: RequestHandler = async ({ url, locals }) => {
	const source = url.searchParams.get('source');
	const id = url.searchParams.get('id');

	if (!source || !id) {
		return Response.json({ error: 'source and id are required' }, { status: 400 });
	}

	if (source === 'bls') {
		const entry = BLS_DB.find(e => e.blsCode === id);
		if (!entry) return Response.json({ error: 'Not found' }, { status: 404 });
		return Response.json({ per100g: entry.per100g });
	}

	if (source === 'usda') {
		const fdcId = Number(id);
		const entry = NUTRITION_DB.find(e => e.fdcId === fdcId);
		if (!entry) return Response.json({ error: 'Not found' }, { status: 404 });
		return Response.json({ per100g: entry.per100g, portions: entry.portions });
	}

	if (source === 'recipe') {
		await dbConnect();
		const query = id.match(/^[0-9a-fA-F]{24}$/) ? { _id: id } : { short_name: id };
		const recipe = await Recipe.findOne(query)
			.select('ingredients nutritionMappings portions finalWeight')
			.lean();
		if (!recipe) return Response.json({ error: 'Not found' }, { status: 404 });

		const mappings = recipe.nutritionMappings || [];
		const ingredients = recipe.ingredients || [];

		// A base recipe used to contribute its nutrients but not its weight, so
		// every per-100 g figure for a recipe with one came out too high — the
		// dough's calories over the toppings' grams.
		const references = await resolveReferences(ingredients, mappings);
		const result = computePer100g(recipe, references);
		const per100g: Record<string, number> = result?.per100g ?? {};
		const totalWeightGrams = result?.totalGrams ?? 0;

		const portions: any[] = [];
		const portionsMatch = recipe.portions?.match(/^(\d+(?:[.,]\d+)?)/);
		const portionCount = portionsMatch ? parseFloat(portionsMatch[1].replace(',', '.')) : 0;
		if (portionCount > 0 && totalWeightGrams > 0) {
			portions.push({ description: '1 Portion', grams: Math.round(totalWeightGrams / portionCount) });
		}

		return Response.json({ per100g, ...(portions.length > 0 && { portions }) });
	}

	if (source === 'off') {
		await dbConnect();
		const entry = await OpenFoodFact.findOne({ barcode: id }).lean();
		if (entry) {
			const portions = offPortions(entry);
			return Response.json({
				// Stored in OFF's grams-for-everything convention; converted on read.
				per100g: offPer100gToAppUnits(entry.per100g as Record<string, number>),
				...(portions.length > 0 && { portions }),
			});
		}
		// Not cached yet — resolve it live, same as the barcode endpoint does. Without
		// this an OFF food that isn't in the local mirror 404s here, which the client
		// surfaces as "Could not load food data" even though the product is resolvable.
		const live = await fetchFromOffApi(id);
		if (!live) return Response.json({ error: 'Not found' }, { status: 404 });
		await cacheOffProduct(live, id);
		return Response.json({
			per100g: live.per100g,
			...(live.portions.length > 0 && { portions: live.portions }),
		});
	}

	if (source === 'custom') {
		// Custom meals are private: only the owner can look one up.
		const user = await requireAuth(locals);
		if (!isObjectIdString(id)) return Response.json({ error: 'Not found' }, { status: 404 });
		await dbConnect();
		const meal = await CustomMeal.findOne({ _id: id, createdBy: user.nickname }).lean();
		if (!meal) return Response.json({ error: 'Not found' }, { status: 404 });

		// Ingredients are references; resolve them live and blend.
		const { per100g, totalGrams } = await resolveMeal(meal);
		const portions = customMealPortions(meal.name, totalGrams);
		return Response.json({ per100g, ...(portions.length > 0 && { portions }) });
	}

	return Response.json({ error: 'Invalid source' }, { status: 400 });
};
