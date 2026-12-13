import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateAltText, DEFAULT_ALT_TEXT_MODEL, type RecipeContext } from '#lib/server/ai/alttext.ts';
import { checkOllamaHealth } from '#lib/server/ai/ollama.ts';
import { Recipe } from '#models/Recipe.ts';
import { requireGroup } from '#lib/server/middleware/auth.ts';
import { rethrowHttp } from '#lib/server/middleware/httpErrors.ts';

export const POST: RequestHandler = async ({ request, locals }) => {
	await requireGroup(locals, 'rezepte_users');

	try {
		const body = await request.json();
		const { shortName, imageIndex, modelName } = body;

		if (!shortName || imageIndex === undefined) {
			throw error(400, 'Missing required fields: shortName and imageIndex');
		}
		// Strings / integers only: an object shortName ({"$ne": null}) would act as a
		// query operator and pick an arbitrary recipe (and so which image is read).
		if (typeof shortName !== 'string' || !Number.isInteger(imageIndex) || imageIndex < 0) {
			throw error(400, 'shortName must be a string and imageIndex a non-negative integer');
		}

		// Check if Ollama is available
		const isOllamaAvailable = await checkOllamaHealth();
		if (!isOllamaAvailable) {
			throw error(503, 'Ollama service is not available. Make sure Ollama is running.');
		}

		// Fetch recipe from database
		const recipe = await Recipe.findOne({ short_name: shortName });
		if (!recipe) {
			throw error(404, 'Recipe not found');
		}

		// Validate image index
		if (!recipe.images || !recipe.images[imageIndex]) {
			throw error(404, 'Image not found at specified index');
		}

		const image = recipe.images[imageIndex];

		// Prepare context for alt text generation
		const context: RecipeContext = {
			name: recipe.name,
			category: recipe.category,
			tags: recipe.tags,
		};

		// Generate alt text in both languages
		const singleStart = Date.now();
		console.log(
			`[alt-text-single] ${shortName} image ${imageIndex} (${image.mediapath}) ` +
				`model=${modelName || DEFAULT_ALT_TEXT_MODEL}`
		);
		const altTextResult = await generateAltText(
			image.mediapath,
			context,
			modelName || DEFAULT_ALT_TEXT_MODEL
		);
		console.log(
			`[alt-text-single] ${shortName} done in ${((Date.now() - singleStart) / 1000).toFixed(1)}s`
		);

		// Update recipe in database
		recipe.images[imageIndex].alt = altTextResult.de;

		// Ensure translations.en.images array exists and has the right length
		if (!recipe.translations) {
			(recipe as any).translations = { en: { images: [] } };
		}
		if (!recipe.translations!.en) {
			(recipe.translations as any).en = { images: [] };
		}
		if (!recipe.translations!.en!.images) {
			(recipe.translations!.en as any).images = [];
		}

		// Ensure the en.images array has entries for all images
		while (recipe.translations!.en!.images!.length <= imageIndex) {
			recipe.translations!.en!.images!.push({ alt: '', caption: '' } as any);
		}

		// Update English alt text
		recipe.translations!.en!.images![imageIndex].alt = altTextResult.en;

		// Save to database
		await recipe.save();

		return Response.json({
			success: true,
			altText: altTextResult,
			message: 'Alt text generated and saved successfully',
		});
	} catch (err) {
		console.error('Error generating alt text:', err);

		rethrowHttp(err);

		throw error(500, err instanceof Error ? err.message : 'Failed to generate alt text');
	}
};
