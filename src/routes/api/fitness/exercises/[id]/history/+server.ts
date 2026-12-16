import type { RequestHandler } from './$types';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { getEnrichedExerciseById } from '#lib/data/exercisedb.ts';
import { entriesOf, exerciseIdsFor } from '#lib/data/exerciseAliases.ts';
import { dbConnect } from '#utils/db.ts';
import { WorkoutSession } from '#models/WorkoutSession.ts';

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const user = await requireAuth(locals);

	const exercise = getEnrichedExerciseById(params.id);
	if (!exercise) {
		return Response.json({ error: 'Exercise not found' }, { status: 404 });
	}

	const limit = parseInt(url.searchParams.get('limit') || '20');
	const offset = parseInt(url.searchParams.get('offset') || '0');

	await dbConnect();

	const sessions = await WorkoutSession.find({
		createdBy: user.nickname,
		'exercises.exerciseId': { $in: exerciseIdsFor(params.id) }
	})
		.sort({ startTime: -1 })
		.skip(offset)
		.limit(limit)
		.lean();

	// Extract only the relevant exercise data from each session
	const history = sessions.map((session) => {
		const entries = entriesOf(session.exercises, params.id);
		return {
			sessionId: session._id,
			sessionName: session.name,
			date: session.startTime,
			sets: entries.flatMap((e) => e.sets),
			notes: entries.map((e) => e.notes).filter(Boolean).join('\n') || undefined
		};
	});

	const total = await WorkoutSession.countDocuments({
		createdBy: user.nickname,
		'exercises.exerciseId': { $in: exerciseIdsFor(params.id) }
	});

	return Response.json({ history, total, limit, offset });
};
