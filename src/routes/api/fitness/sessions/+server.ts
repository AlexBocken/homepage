import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { WorkoutSession } from '#models/WorkoutSession.ts';
import type { IPr } from '#models/WorkoutSession.ts';
import { WorkoutTemplate } from '#models/WorkoutTemplate.ts';
import { getExerciseById, getExerciseMetrics, exercises } from '#lib/data/exercises.ts';
import { entriesOf, exerciseIdsFor, setsByExercise, withCanonicalIds } from '#lib/data/exerciseAliases.ts';
import { searchAllExercises } from '#lib/data/exercisedb.ts';
import { detectCardioPrs } from '#lib/data/cardioPrRanges.ts';
import { simplifyTrack } from '#lib/server/simplifyTrack.ts';
import { computeSessionKcal } from '#lib/server/computeSessionKcal.ts';
import { matchSessionAgainstAllSegments, sessionBbox } from '#lib/server/segments.ts';
import { addRunToGrid } from '#lib/server/segmentGrid.ts';
import { advanceSchedulePointer } from '#lib/server/workoutSchedule.ts';
import { computeBestEfforts, gatherSessionTrack } from '#lib/fitness/bestEfforts.ts';
import { activityKind } from '#lib/server/bestEffortsBackfill.ts';
import { detectBestEffortPrs, type BestEffortPr } from '#lib/server/bestEffortPrs.ts';
import { estimatedOneRepMax } from '#lib/fitness/strength.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { weatherForTrack } from '#lib/server/weather.ts';
import mongoose from 'mongoose';

const GPS_ACTIVITIES = new Set(['running', 'walking', 'cycling', 'hiking']);

// Stretch/yoga exercise ids (memoised) — a "stretching" session contains one.
let _stretchIds: string[] | null = null;
function stretchExerciseIds(): string[] {
  if (!_stretchIds) _stretchIds = searchAllExercises({ stretchFilter: 'stretch' }).flatMap((e) => exerciseIdsFor(e.id));
  return _stretchIds;
}

/** Lower case, without hyphens and spaces, and without the s each word may end in: "Bicep curls" finds "Biceps Curl". */
const normName = (s: string) =>
  s.toLowerCase().split(/[^a-z0-9]+/).map((word) => word.replace(/s$/, '')).join('');

/** Catalog exercise ids whose (en/de) name contains the query (plural-tolerant). */
function exerciseIdsMatching(query: string): string[] {
  const needle = normName(query);
  if (needle.length < 2) return [];
  const ids: string[] = [];
  for (const e of exercises) {
    const names = [e.name, e.de?.name].filter(Boolean) as string[];
    if (names.some((nm) => normName(nm).includes(needle))) ids.push(...exerciseIdsFor(e.id));
  }
  return ids;
}

/** Build the `q` text-search OR clauses: name, exercise name/id, numeric metric. */
function searchClauses(q: string): Record<string, unknown>[] {
  const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const or: Record<string, unknown>[] = [{ name: rx }, { 'exercises.name': rx }];

  const ids = exerciseIdsMatching(q);
  if (ids.length) or.push({ 'exercises.exerciseId': { $in: ids } });

  // Numeric tokens like "95kg", "10km", "8 reps" → match a logged set's metric.
  const kg = q.match(/([\d.]+)\s*kg\b/i);
  const km = q.match(/([\d.]+)\s*km\b/i);
  const rep = q.match(/([\d.]+)\s*(?:reps?|x)\b/i);
  if (kg) or.push({ 'exercises.sets.weight': Number(kg[1]) });
  if (km) or.push({ 'exercises.sets.distance': Number(km[1]) });
  if (rep) or.push({ 'exercises.sets.reps': Number(rep[1]) });
  if (!kg && !km && !rep && /^[\d.]+$/.test(q.trim())) {
    const n = Number(q.trim());
    or.push(
      { 'exercises.sets.weight': n },
      { 'exercises.sets.distance': n },
      { 'exercises.sets.reps': n }
    );
  }
  return or;
}

// GET /api/fitness/sessions - Get all workout sessions for the user
export const GET: RequestHandler = async ({ url, locals }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();

    const limit = parseInt(url.searchParams.get('limit') || '20');
    const offset = parseInt(url.searchParams.get('offset') || '0');
    const month = url.searchParams.get('month'); // YYYY-MM

    const query: Record<string, any> = { createdBy: user.nickname };
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const start = new Date(month + '-01T00:00:00.000Z');
      const end = new Date(start);
      end.setMonth(end.getMonth() + 1);
      query.startTime = { $gte: start, $lt: end };
    }

    // Date-range filter (YYYY-MM-DD, inclusive).
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (/^\d{4}-\d{2}-\d{2}$/.test(from ?? '') || /^\d{4}-\d{2}-\d{2}$/.test(to ?? '')) {
      query.startTime = { ...(query.startTime ?? {}) };
      if (from) query.startTime.$gte = new Date(`${from}T00:00:00.000`);
      if (to) query.startTime.$lte = new Date(`${to}T23:59:59.999`);
    }

    // --- Optional filters (history search) ---
    const num = (k: string) => {
      const v = url.searchParams.get(k);
      if (v == null || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const range = (field: string, minK: string, maxK: string) => {
      const lo = num(minK);
      const hi = num(maxK);
      if (lo == null && hi == null) return;
      query[field] = {};
      if (lo != null) query[field].$gte = lo;
      if (hi != null) query[field].$lte = hi;
    };

    const q = url.searchParams.get('q')?.trim();
    if (q) query.$or = searchClauses(q);
    range('duration', 'minDuration', 'maxDuration');
    range('totalDistance', 'minDistance', 'maxDistance');

    const templateIds = url.searchParams.getAll('templateId').filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (templateIds.length) query.templateId = { $in: templateIds };

    const exerciseId = url.searchParams.get('exerciseId');
    if (exerciseId) query['exercises.exerciseId'] = { $in: exerciseIdsFor(exerciseId) };

    // "weightlifting" = a strength session: has volume, no GPS activity type.
    const strengthMatch = {
      totalVolume: { $gt: 0 },
      $or: [{ activityType: { $exists: false } }, { activityType: null }]
    };
    const include = url.searchParams.getAll('activityType').filter(Boolean);
    const exclude = url.searchParams.getAll('notActivityType').filter(Boolean);
    const and: Record<string, unknown>[] = [...((query.$and as Record<string, unknown>[]) ?? [])];

    if (include.length) {
      const gps = include.filter((a) => GPS_ACTIVITIES.has(a));
      const or: Record<string, unknown>[] = [];
      if (gps.length) or.push({ activityType: { $in: gps } });
      if (include.includes('strength')) or.push(strengthMatch);
      if (include.includes('stretching')) or.push({ 'exercises.exerciseId': { $in: stretchExerciseIds() } });
      if (or.length) and.push({ $or: or });
    }
    if (exclude.length) {
      const gps = exclude.filter((a) => GPS_ACTIVITIES.has(a));
      // $nin also keeps docs missing activityType, so excluding a GPS type never
      // drops strength/stretching sessions.
      if (gps.length) and.push({ activityType: { $nin: gps } });
      if (exclude.includes('strength')) and.push({ $nor: [strengthMatch] });
      if (exclude.includes('stretching')) and.push({ 'exercises.exerciseId': { $nin: stretchExerciseIds() } });
    }
    if (and.length) query.$and = and;

    // Projection matches what SessionCard + the history page actually read.
    // Drops notes, templateId/Name, mode, activityType, endTime, gpsTrack(s),
    // and session-level gpsPreview — the list view uses only the per-exercise
    // gpsPreview for its polyline. Detail view hits a separate endpoint
    // (/api/fitness/sessions/[id]) which keeps the full document.
    const [sessions, total] = await Promise.all([
      WorkoutSession.find(query)
        .select(
          'name startTime duration totalVolume totalDistance prs bestEffortPrs segmentPrs kcalEstimate updatedAt ' +
          'exercises.exerciseId exercises.totalDistance exercises.gpsPreview exercises.sets'
        )
        .sort({ startTime: -1 })
        .limit(limit)
        .skip(offset)
        .lean(),
      WorkoutSession.countDocuments(query)
    ]);

    return Response.json({ sessions, total, limit, offset });
  } catch (error) {
    console.error('Error fetching workout sessions:', error);
    return Response.json({ error: 'Failed to fetch workout sessions' }, { status: 500 });
  }
};

// POST /api/fitness/sessions - Create a new workout session
export const POST: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();
    
    const data = await request.json();
    const { templateId, name, mode, activityType, startTime, endTime, notes, gpsTrack, totalDistance: gpsDistance } = data;
    // A phone that was offline, or still runs an older version, may send ids that have been merged since.
    const exercises = Array.isArray(data.exercises) ? withCanonicalIds<any>(data.exercises) : data.exercises;

    if (!name || (!exercises?.length && !gpsTrack?.length)) {
      return Response.json({ error: 'Name and at least one exercise or GPS track required' }, { status: 400 });
    }

    let templateName;
    if (templateId) {
      // Only the caller's own templates; a foreign or malformed id is ignored.
      const template = mongoose.Types.ObjectId.isValid(String(templateId))
        ? await WorkoutTemplate.findOne({ _id: String(templateId), createdBy: user.nickname })
        : null;
      if (template) {
        templateName = template.name;
      }
    }

    // Compute totalVolume and totalDistance
    let totalVolume = 0;
    let totalDistance = gpsDistance ?? 0;
    for (const ex of (exercises ?? [])) {
      const exercise = getExerciseById(ex.exerciseId);
      const metrics = getExerciseMetrics(exercise);
      const isCardio = metrics.includes('distance');
      const isBilateral = exercise?.bilateral ?? false;
      for (const s of (ex.sets ?? [])) {
        if (!s.completed) continue;
        if (isCardio) {
          totalDistance += s.distance ?? 0;
        } else {
          totalVolume += (s.weight ?? 0) * (s.reps ?? 0) * (isBilateral ? 2 : 1);
        }
      }
    }

    // Detect PRs by comparing against previous best for each exercise
    const prs: IPr[] = [];
    for (const ex of setsByExercise<any>(exercises ?? [])) {
      const exercise = getExerciseById(ex.exerciseId);
      const metrics = getExerciseMetrics(exercise);
      const isCardio = metrics.includes('distance');

      const completedSets = ex.sets.filter((s: { completed: boolean }) => s.completed);
      if (completedSets.length === 0) continue;

      // Find previous best for this exercise
      const prevSessions = await WorkoutSession.find({
        createdBy: user.nickname,
        'exercises.exerciseId': { $in: exerciseIdsFor(ex.exerciseId) },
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

    // Generate GPS preview for top-level GPS track
    const gpsPreview = gpsTrack?.length >= 2 ? simplifyTrack(gpsTrack) : undefined;

    // Generate gpsPreview for exercise-level GPS tracks
    const processedExercises = (exercises ?? []).map((ex: any) => {
      if (ex.gpsTrack?.length >= 2 && !ex.gpsPreview) {
        return { ...ex, gpsPreview: simplifyTrack(ex.gpsTrack) };
      }
      return ex;
    });

    // Compute kcal estimate using best available method (GPS + demographics)
    const kcalEstimate = await computeSessionKcal(processedExercises, user.nickname);

    // Bounding box over all GPS points, for segment-match prefiltering.
    const gpsBbox = sessionBbox({ gpsTrack, exercises: processedExercises }) ?? undefined;

    // Fastest continuous Nk splits, cached on the run so the best-efforts
    // dashboard / leaderboard queries stay cheap. Tracked for foot (pace) and
    // cycling (speed) on separate boards; untracked activity types get none.
    const beKind = activityKind(activityType);
    const bestEfforts = beKind
      ? computeBestEfforts(gatherSessionTrack({ gpsTrack, exercises: processedExercises }))
      : [];

    const workoutSession = new WorkoutSession({
      templateId,
      templateName,
      name,
      mode: mode ?? (gpsTrack?.length ? 'gps' : 'manual'),
      activityType: activityType ?? undefined,
      exercises: processedExercises,
      startTime: startTime ? new Date(startTime) : new Date(),
      endTime: endTime ? new Date(endTime) : undefined,
      duration: endTime && startTime ? Math.round((new Date(endTime).getTime() - new Date(startTime).getTime()) / (1000 * 60)) : undefined,
      totalVolume: totalVolume > 0 ? totalVolume : undefined,
      totalDistance: totalDistance > 0 ? totalDistance : undefined,
      gpsTrack: gpsTrack?.length ? gpsTrack : undefined,
      gpsPreview,
      gpsBbox,
      prs: prs.length > 0 ? prs : undefined,
      bestEfforts: bestEfforts.length > 0 ? bestEfforts : undefined,
      kcalEstimate,
      notes,
      createdBy: user.nickname
    });

    await workoutSession.save();

    // Advance the workout-schedule rotation pointer (best-effort).
    if (templateId) {
      try {
        await advanceSchedulePointer(user.nickname, String(templateId));
      } catch (err) {
        console.error('Schedule pointer update failed:', err);
      }
    }

    // Match against segments (never fail the save on a matching error).
    let segmentAchievements;
    try {
      segmentAchievements = await matchSessionAgainstAllSegments(workoutSession);
    } catch (err) {
      console.error('Segment matching failed:', err);
    }

    // Feed the run into the auto-detect grid (best-effort).
    try {
      await addRunToGrid(user.nickname, String(workoutSession._id), {
        activityType: workoutSession.activityType,
        gpsTrack,
        exercises: processedExercises
      });
    } catch (err) {
      console.error('Segment grid update failed:', err);
    }

    // New all-time "fastest Nk" records set by this run (never fail the save).
    let bestEffortPrs: BestEffortPr[] = [];
    try {
      if (bestEfforts.length > 0 && beKind) {
        bestEffortPrs = await detectBestEffortPrs(user.nickname, workoutSession._id, bestEfforts, beKind, workoutSession.startTime);
      }
    } catch (err) {
      console.error('Best-effort PR detection failed:', err);
    }

    // Persist the records this run earned (new distance PRs + segment PB/KOM) so
    // they count toward the run's PR total on history and cards, not just in this
    // response. Best-effort; never fail the save on a write error here.
    try {
      const segmentPrs = (segmentAchievements ?? [])
        .filter((a) => a.isPB || a.isKOM)
        .map((a) => ({
          segmentId: a.segmentId,
          segmentName: a.segmentName,
          distance: a.distance,
          elapsedSeconds: a.elapsedSeconds,
          isPB: a.isPB,
          isKOM: a.isKOM
        }));
      if ((bestEffortPrs?.length ?? 0) > 0 || segmentPrs.length > 0) {
        workoutSession.bestEffortPrs = bestEffortPrs?.length ? bestEffortPrs : undefined;
        workoutSession.segmentPrs = segmentPrs.length ? segmentPrs : undefined;
        await workoutSession.save();
      }
    } catch (err) {
      console.error('Persisting run PRs failed:', err);
    }

    // What the weather was doing, for a run that recorded where it went. Awaited so the
    // reading is on the session the completion screen navigates to, but bounded by the
    // lookup's own 2.5s timeout and swallowed on failure — an offline save must not wait
    // on a weather service, and a missing reading is filled in later by Recalculate.
    try {
      const track = gatherSessionTrack({ gpsTrack, exercises: processedExercises });
      if (track.length > 0) {
        const weather = await weatherForTrack(track);
        if (weather) {
          workoutSession.weather = weather;
          await workoutSession.save();
        }
      }
    } catch (err) {
      console.error('Weather lookup failed:', err);
    }

    return Response.json({ session: workoutSession, segmentAchievements, bestEffortPrs }, { status: 201 });
  } catch (error) {
    console.error('Error creating workout session:', error);
    return Response.json({ error: 'Failed to create workout session' }, { status: 500 });
  }
};