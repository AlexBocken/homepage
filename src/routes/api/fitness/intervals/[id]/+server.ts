import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { IntervalTemplate, validateIntervalEntries } from '#models/IntervalTemplate.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { assertObjectId } from '#lib/server/ownedResource.ts';

export const GET: RequestHandler = async ({ params, locals }) => {
  const user = await requireAuth(locals);

  assertObjectId(params.id, 'template ID');

  try {
    await dbConnect();

    const template = await IntervalTemplate.findOne({
      _id: params.id,
      createdBy: user.nickname
    });

    if (!template) {
      return Response.json({ error: 'Template not found' }, { status: 404 });
    }

    return Response.json({ template });
  } catch (error) {
    console.error('Error fetching interval template:', error);
    return Response.json({ error: 'Failed to fetch interval template' }, { status: 500 });
  }
};

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const user = await requireAuth(locals);

  assertObjectId(params.id, 'template ID');

  try {
    await dbConnect();

    const data = await request.json();
    const { name, steps } = data;

    if (!name || !steps) {
      return Response.json({ error: 'Name and at least one step are required' }, { status: 400 });
    }

    const validationError = validateIntervalEntries(steps);
    if (validationError) return Response.json({ error: validationError }, { status: 400 });

    const template = await IntervalTemplate.findOneAndUpdate(
      { _id: params.id, createdBy: user.nickname },
      { name, steps },
      { returnDocument: 'after' }
    );

    if (!template) {
      return Response.json({ error: 'Template not found or unauthorized' }, { status: 404 });
    }

    return Response.json({ template });
  } catch (error) {
    console.error('Error updating interval template:', error);
    return Response.json({ error: 'Failed to update interval template' }, { status: 500 });
  }
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const user = await requireAuth(locals);

  assertObjectId(params.id, 'template ID');

  try {
    await dbConnect();

    const template = await IntervalTemplate.findOneAndDelete({
      _id: params.id,
      createdBy: user.nickname
    });

    if (!template) {
      return Response.json({ error: 'Template not found or unauthorized' }, { status: 404 });
    }

    return Response.json({ message: 'Template deleted successfully' });
  } catch (error) {
    console.error('Error deleting interval template:', error);
    return Response.json({ error: 'Failed to delete interval template' }, { status: 500 });
  }
};
