import { type RequestHandler } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { briefQueryConfig } from '#lib/server/recipeHelpers.ts';
import { DISTINCT_LIST_CACHE } from '#lib/server/recipeBriefs.ts';

export const GET: RequestHandler = async ({ params, setHeaders }) => {
  const { approvalFilter, prefix } = briefQueryConfig(params.recipeLang!);
  await dbConnect();

  const field = `${prefix}category`;
  const categories = await Recipe.distinct(field, approvalFilter).lean();

  setHeaders({ 'Cache-Control': DISTINCT_LIST_CACHE });

  return Response.json(categories);
};
