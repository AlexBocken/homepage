import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { IntervalTemplate, validateIntervalEntries } from '#models/IntervalTemplate.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

export const GET: RequestHandler = async ({ locals }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();
    const templates = await IntervalTemplate.find({ createdBy: user.nickname }).sort({ updatedAt: -1 });
    return Response.json({ templates });
  } catch (error) {
    console.error('Error fetching interval templates:', error);
    return Response.json({ error: 'Failed to fetch interval templates' }, { status: 500 });
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);

  try {
    await dbConnect();
    const data = await request.json();
    const { name, steps } = data;

    if (!name || !steps) {
      return Response.json({ error: 'Name and at least one step are required' }, { status: 400 });
    }

    const validationError = validateIntervalEntries(steps);
    if (validationError) return Response.json({ error: validationError }, { status: 400 });

    const template = new IntervalTemplate({
      name,
      steps,
      createdBy: user.nickname
    });

    await template.save();
    return Response.json({ template }, { status: 201 });
  } catch (error) {
    console.error('Error creating interval template:', error);
    return Response.json({ error: 'Failed to create interval template' }, { status: 500 });
  }
};
