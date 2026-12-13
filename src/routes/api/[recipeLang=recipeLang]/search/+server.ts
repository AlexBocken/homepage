import { type RequestHandler } from '@sveltejs/kit';
import type { BriefRecipeType } from '#types/types.ts';
import { Recipe } from '#models/Recipe.ts';
import { dbConnect } from '#utils/db.ts';
import { isEnglish, briefQueryConfig, toBrief } from '#lib/server/recipeHelpers.ts';
import { recipeOverlapsMonth } from '#lib/js/seasonRange.ts';
import { optionalAuth } from '#lib/server/middleware/auth.ts';

export const GET: RequestHandler = async ({ url, params, locals }) => {
  await dbConnect();

  const { approvalFilter, prefix, projection } = briefQueryConfig(params.recipeLang!);
  const en = isEnglish(params.recipeLang!);

  const query = url.searchParams.get('q')?.toLowerCase().trim() || '';
  const category = url.searchParams.get('category');

  const singleTag = url.searchParams.get('tag');
  const multipleTags = url.searchParams.get('tags');
  const tags = multipleTags
    ? multipleTags.split(',').map(t => t.trim()).filter(Boolean)
    : (singleTag ? [singleTag] : []);

  const icon = url.searchParams.get('icon');

  const singleSeason = url.searchParams.get('season');
  const multipleSeasons = url.searchParams.get('seasons');
  const seasons = multipleSeasons
    ? multipleSeasons.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n))
    : (singleSeason ? [parseInt(singleSeason)].filter(n => !isNaN(n)) : []);

  const favoritesOnly = url.searchParams.get('favorites') === 'true';

  try {
    let dbQuery: Record<string, unknown> = { ...approvalFilter };

    if (category) {
      dbQuery[`${prefix}category`] = category;
    }
    if (tags.length > 0) {
      dbQuery[`${prefix}tags`] = { $all: tags };
    }
    if (icon) {
      dbQuery.icon = icon;
    }

    const dbRecipes = await Recipe.find(dbQuery, projection).lean();
    let recipes: BriefRecipeType[] = dbRecipes.map(r => toBrief(r, params.recipeLang!));

    // Season filter: ranges with movable anchors can't be expressed in Mongo,
    // so filter in-app. Range-based recipes resolve to concrete intervals via
    // the shared evaluator; the recipe matches if any selected month overlaps
    // any of its ranges in the current civil year (with year-wrap handling).
    if (seasons.length > 0) {
      recipes = recipes.filter(r => seasons.some(m => recipeOverlapsMonth(r as any, m)));
    }

    // Handle favorites filter
    const user = await optionalAuth(locals);
    if (favoritesOnly && user) {
      const { UserFavorites } = await import('#models/UserFavorites.ts');
      const userFavorites = await UserFavorites.findOne({ username: user.nickname });
      if (userFavorites?.favorites) {
        const favoriteIds = userFavorites.favorites;
        recipes = recipes.filter(recipe => favoriteIds.some(id => id.toString() === recipe._id?.toString()));
      } else {
        recipes = [];
      }
    }

    // Apply text search
    if (query) {
      const searchTerms = query.normalize('NFD').replace(/\p{Diacritic}/gu, "").split(" ");
      recipes = recipes.filter(recipe => {
        const searchString = `${recipe.name} ${recipe.description || ''} ${recipe.tags?.join(' ') || ''}`.toLowerCase()
          .normalize('NFD').replace(/\p{Diacritic}/gu, "").replace(/&shy;|­/g, '');
        return searchTerms.every(term => searchString.includes(term));
      });
    }

    return Response.json(recipes);
  } catch (e) {
    return Response.json({ error: 'Search failed' }, { status: 500 });
  }
};
