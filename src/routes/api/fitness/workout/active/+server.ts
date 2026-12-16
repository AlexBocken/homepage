import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { withCanonicalIds } from '#lib/data/exerciseAliases.ts';
import { ActiveWorkout } from '#models/ActiveWorkout.ts';
import { WorkoutSession } from '#models/WorkoutSession.ts';
import { broadcast } from '#lib/server/sseManager.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

// GET /api/fitness/workout/active — fetch current active workout
export const GET: RequestHandler = async ({ locals }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();
    const doc = await ActiveWorkout.findOne({ userId: user.nickname }).lean();
    if (!doc) {
      return Response.json({ active: false });
    }
    return Response.json({ active: true, workout: doc });
  } catch (error) {
    console.error('Error fetching active workout:', error);
    return Response.json({ error: 'Failed to fetch active workout' }, { status: 500 });
  }
};

// PUT /api/fitness/workout/active — create or update active workout state
export const PUT: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();
    const data = await request.json();
    const { name, notes, mode, activityType, templateId, exercises, paused, elapsed, savedAt, expectedVersion, restStartedAt, restTotal, restExerciseIdx, restSetIdx, holdStartedAt, holdTotal, holdExerciseIdx, holdSetIdx } = data;

    if (!name) {
      return Response.json({ error: 'Name is required' }, { status: 400 });
    }

    const userId = user.nickname;
    const existing = await ActiveWorkout.findOne({ userId });

    if (existing && expectedVersion != null && existing.version !== expectedVersion) {
      // Conflict — client is out of date
      return Response.json(
        { error: 'Version conflict', workout: existing },
        { status: 409 }
      );
    }

    const newVersion = existing ? existing.version + 1 : 1;

    const doc = await ActiveWorkout.findOneAndUpdate(
      { userId },
      {
        $set: {
          name,
          notes: notes ?? '',
          mode: mode ?? 'manual',
          activityType: activityType ?? null,
          templateId: templateId ?? null,
          exercises: withCanonicalIds(exercises ?? []),
          paused: paused ?? false,
          elapsed: elapsed ?? 0,
          savedAt: savedAt ?? Date.now(),
          restStartedAt: restStartedAt ?? null,
          restTotal: restTotal ?? 0,
          restExerciseIdx: restExerciseIdx ?? -1,
          restSetIdx: restSetIdx ?? -1,
          holdStartedAt: holdStartedAt ?? null,
          holdTotal: holdTotal ?? 0,
          holdExerciseIdx: holdExerciseIdx ?? -1,
          holdSetIdx: holdSetIdx ?? -1,
          version: newVersion
        },
        $setOnInsert: { userId }
      },
      { upsert: true, returnDocument: 'after', lean: true }
    );

    // Broadcast to all other connected devices
    broadcast(userId, 'update', doc);

    return Response.json({ workout: doc });
  } catch (error) {
    console.error('Error updating active workout:', error);
    return Response.json({ error: 'Failed to update active workout' }, { status: 500 });
  }
};

// DELETE /api/fitness/workout/active — clear active workout (finish/cancel)
// Optional ?sessionId=<id> attaches the just-saved session to the broadcast so
// other devices can render the finish overview instead of a blank page.
export const DELETE: RequestHandler = async ({ locals, url }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();
    const userId = user.nickname;
    await ActiveWorkout.deleteOne({ userId });

    const sessionId = url.searchParams.get('sessionId');
    let sessionDoc: unknown = null;
    if (sessionId) {
      try {
        sessionDoc = await WorkoutSession.findOne({ _id: sessionId, createdBy: userId }).lean();
      } catch {
        sessionDoc = null;
      }
    }

    broadcast(userId, 'finished', { active: false, session: sessionDoc });

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error deleting active workout:', error);
    return Response.json({ error: 'Failed to delete active workout' }, { status: 500 });
  }
};
