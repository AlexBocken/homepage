import { type RequestHandler } from '@sveltejs/kit';
import { UserFavorites } from '#models/UserFavorites.ts';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import type { RecipeModelType } from '#types/types.ts';
import { error } from '@sveltejs/kit';
import { briefQueryConfig, toBrief } from '#lib/server/recipeHelpers.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

/**
 * The favourites listing browses with the same filter rail as every other one,
 * so it needs the same brief shape: season ranges and the macro facet the
 * nutrition sliders read, and none of the ingredients and instructions a card
 * never shows.
 */
export const GET: RequestHandler = async ({ params, locals }) => {
  const user = await requireAuth(locals);

  await dbConnect();

  try {
    const userFavorites = await UserFavorites.findOne({
      username: user.nickname
    }).lean();

    if (!userFavorites?.favorites?.length) {
      return Response.json([]);
    }

    const { approvalFilter, projection } = briefQueryConfig(params.recipeLang!);

    const recipes = await Recipe.find({
      _id: { $in: userFavorites.favorites } as any,
      ...approvalFilter
    }, projection).lean() as unknown as RecipeModelType[];

    return Response.json(recipes.map((recipe) => toBrief(recipe, params.recipeLang!)));
  } catch (e) {
    throw error(500, 'Failed to fetch favorite recipes');
  }
};
