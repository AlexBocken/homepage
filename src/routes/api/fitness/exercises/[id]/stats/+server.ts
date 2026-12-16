import type { RequestHandler } from './$types';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { getExerciseById, loggedMetrics } from '#lib/data/exerciseLookup.ts';
import { entriesOf, exerciseIdsFor } from '#lib/data/exerciseAliases.ts';
import { dbConnect } from '#utils/db.ts';
import { WorkoutSession } from '#models/WorkoutSession.ts';
import { estimatedOneRepMax } from '#lib/fitness/strength.ts';

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = await requireAuth(locals);

	const exercise = getExerciseById(params.id);
	if (!exercise) {
		return Response.json({ error: 'Exercise not found' }, { status: 404 });
	}

	await dbConnect();

	const sessions = await WorkoutSession.find({
		createdBy: user.nickname,
		'exercises.exerciseId': { $in: exerciseIdsFor(params.id) }
	})
		.sort({ startTime: 1 })
		.lean();

	const setsOf = (session: (typeof sessions)[0]) =>
		entriesOf(session.exercises, params.id).flatMap((e) => e.sets).filter((s) => s.completed);

	// Distance and time. Whatever the sets hold counts, as what an exercise logs can have changed since.
	// A run in three parts is one run, but of three holds only the longest says something.
	const isCardio = loggedMetrics(exercise, sessions.flatMap(setsOf)).includes('distance');
	const distanceOverTime: { date: Date; value: number }[] = [];
	const durationOverTime: { date: Date; value: number }[] = [];
	for (const session of sessions) {
		const sets = setsOf(session);
		const total = (values: number[]) => Math.round(values.reduce((sum, v) => sum + v, 0) * 100) / 100;
		const distance = total(sets.map((s) => s.distance ?? 0));
		const durations = sets.map((s) => s.duration ?? 0);
		const duration = isCardio ? total(durations) : Math.max(0, ...durations);
		if (distance > 0) distanceOverTime.push({ date: session.startTime, value: distance });
		if (duration > 0) durationOverTime.push({ date: session.startTime, value: duration });
	}

	// Strength stats
	const est1rmOverTime: { date: Date; value: number }[] = [];
	const maxWeightOverTime: { date: Date; value: number }[] = [];
	const totalVolumeOverTime: { date: Date; value: number }[] = [];

	const repRecords = new Map<
		number,
		{ weight: number; reps: number; rpe?: number; date: Date; estimated1rm: number }
	>();
	let bestEst1rm = 0;
	let bestMaxWeight = 0;
	let bestMaxVolume = 0;

	for (const session of sessions) {
		const completedSets = setsOf(session).filter((s) => s.weight && s.reps && s.reps > 0);
		if (completedSets.length === 0) continue;

		let sessionBestEst1rm = 0;
		let sessionMaxWeight = 0;
		let sessionVolume = 0;

		for (const set of completedSets) {
			const weight = set.weight!;
			const reps = set.reps!;
			const est1rm = estimatedOneRepMax(weight, reps);

			sessionBestEst1rm = Math.max(sessionBestEst1rm, est1rm);
			sessionMaxWeight = Math.max(sessionMaxWeight, weight);
			sessionVolume += weight * reps;

			const existing = repRecords.get(reps);
			if (!existing || weight > existing.weight) {
				repRecords.set(reps, {
					weight,
					reps,
					rpe: set.rpe ?? undefined,
					date: session.startTime,
					estimated1rm: est1rm
				});
			}
		}

		est1rmOverTime.push({ date: session.startTime, value: sessionBestEst1rm });
		maxWeightOverTime.push({ date: session.startTime, value: sessionMaxWeight });
		totalVolumeOverTime.push({ date: session.startTime, value: sessionVolume });

		bestEst1rm = Math.max(bestEst1rm, sessionBestEst1rm);
		bestMaxWeight = Math.max(bestMaxWeight, sessionMaxWeight);
		bestMaxVolume = Math.max(bestMaxVolume, sessionVolume);
	}

	const records = [...repRecords.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([reps, data]) => ({
			reps,
			weight: data.weight,
			rpe: data.rpe,
			date: data.date,
			estimated1rm: data.estimated1rm
		}));

	return Response.json({
		charts: {
			est1rmOverTime,
			maxWeightOverTime,
			totalVolumeOverTime,
			distanceOverTime,
			durationOverTime
		},
		personalRecords: {
			estimatedOneRepMax: bestEst1rm,
			maxWeight: bestMaxWeight,
			maxVolume: bestMaxVolume,
			bestDistance: Math.max(0, ...distanceOverTime.map((p) => p.value)),
			bestDuration: Math.max(0, ...durationOverTime.map((p) => p.value))
		},
		records,
		totalSessions: sessions.length
	});
};
