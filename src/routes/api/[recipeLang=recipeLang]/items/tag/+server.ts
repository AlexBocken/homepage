import { type RequestHandler } from '@sveltejs/kit';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { isEnglish, briefQueryConfig } from '#lib/server/recipeHelpers.ts';
import { DISTINCT_LIST_CACHE } from '#lib/server/recipeBriefs.ts';

export const GET: RequestHandler = async ({ params, setHeaders }) => {
  const { approvalFilter } = briefQueryConfig(params.recipeLang!);
  await dbConnect();

  setHeaders({ 'Cache-Control': DISTINCT_LIST_CACHE });

  if (isEnglish(params.recipeLang!)) {
    const recipes = await Recipe.find(approvalFilter, 'translations.en.tags').lean();
    const tagsSet = new Set<string>();
    recipes.forEach(recipe => {
      if (recipe.translations?.en?.tags) {
        recipe.translations.en.tags.forEach((tag: string) => tagsSet.add(tag));
      }
    });
    return Response.json(Array.from(tagsSet).sort());
  }

  const tags = await Recipe.distinct('tags').lean();
  return Response.json(tags);
};
