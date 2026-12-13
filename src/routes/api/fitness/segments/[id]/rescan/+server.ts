import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { Segment } from '#models/Segment.ts';
import { backfillSegment } from '#lib/server/segments.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { assertObjectId } from '#lib/server/ownedResource.ts';

// POST /api/fitness/segments/[id]/rescan — re-run the backfill for a segment
// against history (creator only). Idempotent: rebuilds the segment's efforts.
export const POST: RequestHandler = async ({ params, locals }) => {
  const user = await requireAuth(locals);

  assertObjectId(params.id, 'segment ID');

  try {
    await dbConnect();

    const segment = await Segment.findById(params.id).lean();
    if (!segment) return json({ error: 'Segment not found' }, { status: 404 });
    if (segment.createdBy !== user.nickname) {
      return json({ error: 'Only the creator can rescan' }, { status: 403 });
    }

    const effortCount = await backfillSegment(segment);
    return json({ effortCount });
  } catch (error) {
    console.error('Error rescanning segment:', error);
    return json({ error: 'Failed to rescan segment' }, { status: 500 });
  }
};
