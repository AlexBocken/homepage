import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { DismissedSuggestion } from '#models/DismissedSuggestion.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

// POST /api/fitness/segments/suggestions/dismiss — permanently hide a suggested
// corridor (by its route hash) for the caller.
export const POST: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);

  try {
    const { routeHash } = await request.json();
    if (!routeHash || typeof routeHash !== 'string') {
      return Response.json({ error: 'routeHash required' }, { status: 400 });
    }
    await dbConnect();
    await DismissedSuggestion.updateOne(
      { userId: user.nickname, routeHash },
      { $setOnInsert: { userId: user.nickname, routeHash } },
      { upsert: true }
    );
    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error dismissing suggestion:', error);
    return Response.json({ error: 'Failed to dismiss' }, { status: 500 });
  }
};
