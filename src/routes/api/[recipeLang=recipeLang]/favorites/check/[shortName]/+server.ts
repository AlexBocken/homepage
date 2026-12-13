import { type RequestHandler } from '@sveltejs/kit';
import { UserFavorites } from '#models/UserFavorites.ts';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { error } from '@sveltejs/kit';
import { optionalAuth } from '#lib/server/middleware/auth.ts';
import { rethrowHttp } from '#lib/server/middleware/httpErrors.ts';

export const GET: RequestHandler = async ({ locals, params }) => {
  const user = await optionalAuth(locals);
  
  if (!user) {
    return Response.json({ isFavorite: false });
  }
  
  await dbConnect();
  
  try {
    // Find the recipe by short_name to get its ObjectId
    const recipe = await Recipe.findOne({ short_name: params.shortName });
    if (!recipe) {
      throw error(404, 'Recipe not found');
    }
    
    // Check if this recipe is in the user's favorites
    const userFavorites = await UserFavorites.findOne({ 
      username: user.nickname,
      favorites: recipe._id
    }).lean();
    
    
    return Response.json({
      isFavorite: !!userFavorites
    });
  } catch (e) {
    rethrowHttp(e);
    throw error(500, 'Failed to check favorite status');
  }
};