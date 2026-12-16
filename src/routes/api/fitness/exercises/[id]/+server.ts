import type { RequestHandler } from './$types';
import { getEnrichedExerciseById, findSimilarExercises } from '#lib/data/exercisedb.ts';
import { toSummary, withIcons } from '#lib/server/exerciseCatalog.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

// GET /api/fitness/exercises/[id] - Get enriched exercise with EDB data + similar exercises
export const GET: RequestHandler = async ({ params, locals, url }) => {
	await requireAuth(locals);

	const lang = url.searchParams.get('lang') === 'de' ? 'de' : 'en';
	const exercise = getEnrichedExerciseById(params.id, lang);
	if (!exercise) {
		return Response.json({ error: 'Exercise not found' }, { status: 404 });
	}

	const similar = withIcons(findSimilarExercises(params.id, 4, lang).map(toSummary));

	return Response.json({ exercise, similar });
};
