import type { RequestHandler } from './$types';
import { exerciseDetails, similarExercises, withIcons } from '#lib/server/exerciseCatalog.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

// GET /api/fitness/exercises/[id] - An exercise with its texts, and similar ones
export const GET: RequestHandler = async ({ params, locals, url }) => {
	await requireAuth(locals);

	const lang = url.searchParams.get('lang') === 'de' ? 'de' : 'en';
	const exercise = exerciseDetails(params.id, lang);
	if (!exercise) {
		return Response.json({ error: 'Exercise not found' }, { status: 404 });
	}

	const similar = withIcons(similarExercises(params.id, lang));

	return Response.json({ exercise, similar });
};
