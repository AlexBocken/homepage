import { error, type RequestHandler } from '@sveltejs/kit';
import { ToTryRecipe } from '#models/ToTryRecipe.ts';
import { dbConnect } from '#utils/db.ts';
import { requireGroup } from '#lib/server/middleware/auth.ts';
import { rethrowHttp } from '#lib/server/middleware/httpErrors.ts';

export const GET: RequestHandler = async ({ locals }) => {
  await requireGroup(locals, 'rezepte_users');

  await dbConnect();

  try {
    const items = await ToTryRecipe.find().sort({ createdAt: -1 }).lean();
    return Response.json(items);
  } catch (e) {
    throw error(500, 'Failed to fetch to-try recipes');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  await requireGroup(locals, 'rezepte_users');

  const { name, links, notes } = await request.json();

  if (!name?.trim()) {
    throw error(400, 'Name is required');
  }

  if (!Array.isArray(links) || links.length === 0 || !links.some((l: any) => l.url?.trim())) {
    throw error(400, 'At least one link is required');
  }

  await dbConnect();

  try {
    const item = await ToTryRecipe.create({
      name: name.trim(),
      links: links.filter((l: any) => l.url?.trim()),
      notes: notes?.trim() || ''
    });
    return Response.json(item, { status: 201 });
  } catch (e) {
    throw error(500, 'Failed to create to-try recipe');
  }
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
  await requireGroup(locals, 'rezepte_users');

  const { id, name, links, notes } = await request.json();

  if (!id) {
    throw error(400, 'ID is required');
  }

  if (!name?.trim()) {
    throw error(400, 'Name is required');
  }

  if (!Array.isArray(links) || links.length === 0 || !links.some((l: any) => l.url?.trim())) {
    throw error(400, 'At least one link is required');
  }

  await dbConnect();

  try {
    const item = await ToTryRecipe.findByIdAndUpdate(
      id,
      {
        name: name.trim(),
        links: links.filter((l: any) => l.url?.trim()),
        notes: notes?.trim() || ''
      },
      { returnDocument: 'after' }
    ).lean();

    if (!item) {
      throw error(404, 'Item not found');
    }

    return Response.json(item);
  } catch (e) {
    rethrowHttp(e);
    throw error(500, 'Failed to update to-try recipe');
  }
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
  await requireGroup(locals, 'rezepte_users');

  const { id } = await request.json();

  if (!id) {
    throw error(400, 'ID is required');
  }

  await dbConnect();

  try {
    await ToTryRecipe.findByIdAndDelete(id);
    return Response.json({ success: true });
  } catch (e) {
    throw error(500, 'Failed to delete to-try recipe');
  }
};
