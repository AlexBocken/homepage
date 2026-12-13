import { type RequestHandler } from '@sveltejs/kit';
import { UserFavorites } from '#models/UserFavorites.ts';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { error } from '@sveltejs/kit';
import mongoose from 'mongoose';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { rethrowHttp } from '#lib/server/middleware/httpErrors.ts';

export const GET: RequestHandler = async ({ locals }) => {
  const user = await requireAuth(locals);
  
  await dbConnect();
  
  try {
    const userFavorites = await UserFavorites.findOne({ 
      username: user.nickname 
    }).lean();
    
    
    return Response.json({
      favorites: userFavorites?.favorites || []
    });
  } catch (e) {
    throw error(500, 'Failed to fetch favorites');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);
  
  const { recipeId } = await request.json();
  
  // A string only: an object ({"$ne": null}) would reach the short_name filter
  // as a query operator and match an arbitrary recipe.
  if (typeof recipeId !== 'string' || !recipeId) {
    throw error(400, 'Recipe ID required');
  }
  
  await dbConnect();
  
  try {
    // Validate that the recipe exists and get its ObjectId
    const recipe = await Recipe.findOne({ short_name: recipeId });
    if (!recipe) {
        throw error(404, 'Recipe not found');
    }
    
    await UserFavorites.findOneAndUpdate(
      { username: user.nickname },
      { $addToSet: { favorites: recipe._id } },
      { upsert: true, returnDocument: 'after' }
    );
    
    
    return Response.json({ success: true });
  } catch (e) {
    rethrowHttp(e);
    throw error(500, 'Failed to add favorite');
  }
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);
  
  const { recipeId } = await request.json();
  
  // A string only: an object ({"$ne": null}) would reach the short_name filter
  // as a query operator and match an arbitrary recipe.
  if (typeof recipeId !== 'string' || !recipeId) {
    throw error(400, 'Recipe ID required');
  }
  
  await dbConnect();
  
  try {
    // Find the recipe's ObjectId
    const recipe = await Recipe.findOne({ short_name: recipeId });
    if (!recipe) {
        throw error(404, 'Recipe not found');
    }
    
    await UserFavorites.findOneAndUpdate(
      { username: user.nickname },
      { $pull: { favorites: recipe._id } }
    );
    
    
    return Response.json({ success: true });
  } catch (e) {
    rethrowHttp(e);
    throw error(500, 'Failed to remove favorite');
  }
};