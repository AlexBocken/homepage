import { type RequestHandler } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { error } from '@sveltejs/kit';
import { isEnglish, toEnglishRecipe } from '#lib/js/recipeShapes.ts';
import { POPULATE_DE, POPULATE_EN, recipeDetail } from '#lib/server/recipeDetail.ts';

export const GET: RequestHandler = async ({ params, setHeaders }) => {
  await dbConnect();
  const en = isEnglish(params.recipeLang!);

  // Individual recipes change when the author edits them. 5 min browser + 1 h
  // edge cache with SWR lets proxies keep hot recipes fresh without blocking
  // on the DB; stale content beyond max-age is tolerable here.
  setHeaders({ 'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' });

  const query = en
    ? { 'translations.en.short_name': params.name }
    : { short_name: params.name };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mongoose query builder requires chained .populate() calls
  let dbQuery: any = Recipe.findOne(query);
  for (const p of en ? POPULATE_EN : POPULATE_DE) {
    dbQuery = dbQuery.populate(p);
  }
  const rawRecipe = await dbQuery.lean();

  if (!rawRecipe) {
    throw error(404, 'Recipe not found');
  }

  const recipe = await recipeDetail(rawRecipe);
  if (!en) return Response.json(recipe);

  const english = toEnglishRecipe(recipe);
  if (!english) {
    throw error(404, 'English translation not available for this recipe');
  }
  return Response.json(english);
};
