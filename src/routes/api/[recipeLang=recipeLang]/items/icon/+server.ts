import { type RequestHandler } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { DISTINCT_LIST_CACHE } from '#lib/server/recipeBriefs.ts';

export const GET: RequestHandler = async ({ params, setHeaders }) => {
  await dbConnect();
  const icons = await Recipe.distinct('icon').lean();

  setHeaders({ 'Cache-Control': DISTINCT_LIST_CACHE });

  return Response.json(icons);
};
