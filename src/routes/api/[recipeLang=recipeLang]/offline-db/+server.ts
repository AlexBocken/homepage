import { error, type RequestHandler } from '@sveltejs/kit';
import { recipeChangesSince } from '#lib/server/recipeOfflineCopy.ts';
import type { OfflineHashes } from '#lib/offline/recipeDiff.ts';

const json = (body: string) => new Response(body, { headers: { 'Content-Type': 'application/json' } });

/** The whole collection. Apps from before POST existed still ask for it. */
export const GET: RequestHandler = async () => json(await recipeChangesSince({}));

/** What changed for an app that has the recipes in `known`: `{ [id]: [card hash, page hash] }`. */
export const POST: RequestHandler = async ({ request }) => {
	const known: unknown = (await request.json().catch(() => null))?.known;
	if (!known || typeof known !== 'object' || Array.isArray(known)) error(400, 'known must be an object');
	return json(await recipeChangesSince(known as OfflineHashes));
};
