import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { WorkoutSession } from '#models/WorkoutSession.ts';
import type { IPr } from '#models/WorkoutSession.ts';
import { entriesOf, exerciseIdsFor, setsByExercise } from '#lib/data/exerciseAliases.ts';
import { getExerciseById, loggedMetrics } from '#lib/data/exerciseLookup.ts';
import { detectCardioPrs } from '#lib/data/cardioPrRanges.ts';
import { simplifyTrack } from '#lib/server/simplifyTrack.ts';
import { computeSessionKcal } from '#lib/server/computeSessionKcal.ts';
import { trackDistance } from '#lib/fitness/gpsSeries.js';
import { estimatedOneRepMax } from '#lib/fitness/strength.ts';
import { gatherSessionTrack } from '#lib/fitness/bestEfforts.ts';
import { refreshTrackDerived } from '#lib/server/sessionDerived.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { weatherForTrack } from '#lib/server/weather.ts';
import { assertObjectId } from '#lib/server/ownedResource.ts';

// POST /api/fitness/sessions/[id]/recalculate — recompute derived fields
export const POST: RequestHandler = async ({ params, locals }) => {
	const user = await requireAuth(locals);

	assertObjectId(params.id, 'session ID');

	try {
		await dbConnect();

		const workoutSession = await WorkoutSession.findOne({
			_id: params.id,
			createdBy: user.nickname
		});

		if (!workoutSession) {
			return Response.json({ error: 'Session not found' }, { status: 404 });
		}

		// First refresh per-set distance from the GPS track so a re-snapped /
		// re-imported track flows through to the logged set distance. Single set
		// → exact track length; multiple sets → scaled proportionally (same rule
		// the snap endpoint uses).
		for (const ex of workoutSession.exercises) {
			const isCardio = loggedMetrics(getExerciseById(ex.exerciseId), ex.sets).includes('distance');
			if (!isCardio || !ex.gpsTrack || ex.gpsTrack.length < 2) continue;
			const gpsDist = Math.round(trackDistance(ex.gpsTrack) * 100) / 100;
			const completedWithDist = ex.sets.filter((s) => s.completed && (s.distance ?? 0) > 0);
			const recordedDist = completedWithDist.reduce((sum, s) => sum + (s.distance ?? 0), 0);
			if (completedWithDist.length === 1) {
				completedWithDist[0].distance = gpsDist;
			} else if (recordedDist > 0) {
				const ratio = gpsDist / recordedDist;
				for (const s of completedWithDist) s.distance = Math.round((s.distance ?? 0) * ratio * 100) / 100;
			}
			ex.totalDistance = gpsDist;
		}

		// Recompute totalVolume and totalDistance from the (refreshed) sets.
		let totalVolume = 0;
		let totalDistance = 0;
		for (let i = 0; i < workoutSession.exercises.length; i++) {
			const ex = workoutSession.exercises[i];
			const exercise = getExerciseById(ex.exerciseId);
			const metrics = loggedMetrics(exercise, ex.sets);
			const isCardio = metrics.includes('distance');
			const isBilateral = exercise?.bilateral ?? false;
			for (const s of ex.sets) {
				if (!s.completed) continue;
				if (isCardio) {
					totalDistance += s.distance ?? 0;
				} else {
					totalVolume += (s.weight ?? 0) * (s.reps ?? 0) * (isBilateral ? 2 : 1);
				}
			}

			// Regenerate gpsPreview from gpsTrack if present
			if (ex.gpsTrack && ex.gpsTrack.length >= 2) {
				ex.gpsPreview = simplifyTrack(ex.gpsTrack);
			}
		}

		// Detect PRs
		const prs: IPr[] = [];
		for (const ex of setsByExercise(workoutSession.exercises)) {
			const exercise = getExerciseById(ex.exerciseId);
			const metrics = loggedMetrics(exercise, ex.sets);
			const isCardio = metrics.includes('distance');

			const completedSets = ex.sets.filter(s => s.completed);
			if (completedSets.length === 0) continue;

			// Find previous best (sessions before this one)
			const prevSessions = await WorkoutSession.find({
				createdBy: user.nickname,
				'exercises.exerciseId': { $in: exerciseIdsFor(ex.exerciseId) },
				startTime: { $lt: workoutSession.startTime }
			}).sort({ startTime: -1 }).limit(50).lean();

			if (isCardio) {
				prs.push(...detectCardioPrs(ex.exerciseId, completedSets, prevSessions));
				continue;
			}

			const isBilateral = exercise?.bilateral ?? false;
			const weightMul = isBilateral ? 2 : 1;

			let prevBestWeight = 0;
			let prevBestEst1rm = 0;
			let prevBestVolume = 0;
			for (const ps of prevSessions) {
				for (const s of entriesOf(ps.exercises, ex.exerciseId).flatMap((e) => e.sets)) {
					if (!s.completed || !s.weight || !s.reps) continue;
					prevBestWeight = Math.max(prevBestWeight, s.weight);
					prevBestEst1rm = Math.max(prevBestEst1rm, estimatedOneRepMax(s.weight, s.reps));
					prevBestVolume = Math.max(prevBestVolume, s.weight * s.reps * weightMul);
				}
			}

			let bestWeight = 0;
			let bestEst1rm = 0;
			let bestVolume = 0;
			for (const s of completedSets) {
				if (!s.weight || !s.reps) continue;
				bestWeight = Math.max(bestWeight, s.weight);
				bestEst1rm = Math.max(bestEst1rm, estimatedOneRepMax(s.weight, s.reps));
				bestVolume = Math.max(bestVolume, s.weight * s.reps * weightMul);
			}

			if (bestWeight > prevBestWeight && prevBestWeight > 0) {
				prs.push({ exerciseId: ex.exerciseId, type: 'maxWeight', value: bestWeight });
			}
			if (bestEst1rm > prevBestEst1rm && prevBestEst1rm > 0) {
				prs.push({ exerciseId: ex.exerciseId, type: 'est1rm', value: bestEst1rm });
			}
			if (bestVolume > prevBestVolume && prevBestVolume > 0) {
				prs.push({ exerciseId: ex.exerciseId, type: 'bestSetVolume', value: Math.round(bestVolume) });
			}
		}

		// Recompute kcal estimate using best available method
		const kcalEstimate = await computeSessionKcal(
			workoutSession.exercises,
			user.nickname
		);

		// Stage the recomputed non-track fields; `refreshTrackDerived` saves them
		// along with everything the track implies.
		workoutSession.totalVolume = totalVolume > 0 ? totalVolume : undefined;
		workoutSession.totalDistance = totalDistance > 0 ? totalDistance : undefined;
		workoutSession.prs = prs.length > 0 ? prs : undefined;
		workoutSession.kcalEstimate = kcalEstimate ?? undefined;

		// Recalculate is the endpoint people reach for when a run looks wrong, so
		// it does the whole chain rather than most of it — this used to leave the
		// auto-detect grid on the old track, and never settled a missing
		// activityType, which is exactly the kind of gap that only shows up as a
		// run quietly missing from a board.
		const { bestEffortPrs, segmentPrs } = await refreshTrackDerived(
			workoutSession,
			user.nickname,
			'during recalculate'
		);

		// Weather is the one derived field that comes from outside: fill it in for runs
		// recorded before it was collected, or where the lookup failed at save time. Only
		// when missing — a stored reading describes an hour that is not going to change,
		// and refetching it on every recalculate would spend calls to relearn it.
		let weather = workoutSession.weather ?? null;
		try {
			if (!weather) {
				const track = gatherSessionTrack(workoutSession);
				if (track.length > 0) {
					const found = await weatherForTrack(track);
					if (found) {
						workoutSession.weather = found;
						await workoutSession.save();
						weather = workoutSession.weather ?? null;
					}
				}
			}
		} catch (err) {
			console.error('Weather lookup during recalculate failed:', err);
		}

		return Response.json({
			totalVolume: totalVolume > 0 ? totalVolume : undefined,
			totalDistance: totalDistance > 0 ? totalDistance : undefined,
			prs: prs.length,
			bestEffortPrs: bestEffortPrs.length,
			segmentPrs: segmentPrs.length,
			kcalEstimate,
			weather
		});
	} catch (error) {
		console.error('Error recalculating session:', error);
		return Response.json({ error: 'Failed to recalculate' }, { status: 500 });
	}
};
