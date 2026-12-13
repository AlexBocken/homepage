import type { RequestHandler } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { UserFavorites } from '#models/UserFavorites.ts';
import { dbConnect } from '#utils/db.ts';
import { markRecipesChanged } from '#lib/server/recipeChanges.ts';
import type {RecipeModelType} from '#types/types.ts';
import { error } from '@sveltejs/kit';
import { requireGroup } from '#lib/server/middleware/auth.ts';
import { deleteRecipeImage } from '#lib/server/recipeImages.ts';

export const POST: RequestHandler = async ({request, locals}) => {
	await requireGroup(locals, 'rezepte_users');
  	let message = await request.json()

  	const short_name = message?.old_short_name
	// Without a name, findOne({ short_name: undefined }) matches any recipe.
	if (typeof short_name !== 'string' || !short_name.trim()) {
		throw error(400, 'old_short_name missing');
	}
	await dbConnect();

	// Find the recipe to get its ObjectId before deleting
	const recipe = await Recipe.findOne({short_name: short_name});
	if (!recipe) {
		throw error(404, "Recipe not found");
	}

	// Check if this recipe is referenced by others
	const referencingRecipes = await Recipe.find({
		$or: [
			{ 'ingredients.baseRecipeRef': recipe._id },
			{ 'instructions.baseRecipeRef': recipe._id }
		]
	});

	// Expand all references into regular content before deletion
	for (const depRecipe of referencingRecipes) {
		// Expand ingredient references
		if (depRecipe.ingredients) {
			(depRecipe as any).ingredients = depRecipe.ingredients.flatMap((item: any) => {
				if (item.type === 'reference' && item.baseRecipeRef && item.baseRecipeRef.equals(recipe._id)) {
					if (item.includeIngredients && recipe.ingredients) {
						return recipe.ingredients.filter((i: any) => i.type === 'section' || !i.type);
					}
					return [];
				}
				return [item];
			});
		}

		// Expand instruction references
		if (depRecipe.instructions) {
			(depRecipe as any).instructions = depRecipe.instructions.flatMap((item: any) => {
				if (item.type === 'reference' && item.baseRecipeRef && item.baseRecipeRef.equals(recipe._id)) {
					if (item.includeInstructions && recipe.instructions) {
						return recipe.instructions.filter((i: any) => i.type === 'section' || !i.type);
					}
					return [];
				}
				return [item];
			});
		}

		await depRecipe.save();
	}

	// Remove this recipe from all users' favorites
	await UserFavorites.updateMany(
		{ favorites: recipe._id },
		{ $pull: { favorites: recipe._id } }
	);

	// Nobody may keep pointing at it as a hand-picked related recipe.
	await Recipe.updateMany(
		{ relatedRecipes: recipe._id },
		{ $pull: { relatedRecipes: recipe._id } }
	);

	// Delete the recipe, then its image files
	await Recipe.findOneAndDelete({short_name: short_name});
	markRecipesChanged();
	const images = recipe.images?.length ? recipe.images.map((img: any) => img.mediapath) : [`${short_name}.webp`];
	for (const file of images) await deleteRecipeImage(file);

	return new Response(JSON.stringify({msg: "Deleted recipe successfully"}),{
		    status: 200,
  	});
}
