import { type RequestHandler } from '@sveltejs/kit';
import { rand_array } from '#lib/js/randomize.js';
import { findBriefs, BRIEF_LIST_CACHE } from '#lib/server/recipeBriefs.ts';

export const GET: RequestHandler = async ({ params, setHeaders }) => {
  const briefs = await findBriefs(params.recipeLang!, prefix => ({ [`${prefix}category`]: params.category }));
  setHeaders({ 'Cache-Control': BRIEF_LIST_CACHE });
  return Response.json(rand_array(briefs));
};
