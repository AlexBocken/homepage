import type { RequestHandler } from '@sveltejs/kit';
import { Task } from '#models/Task.ts';
import { dbConnect } from '#utils/db.ts';
import { error } from '@sveltejs/kit';
import { requireAuth } from '#lib/server/middleware/auth.ts';

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  await requireAuth(locals);

  const data = await request.json();
  const { title, description, assignees, tags, difficulty, refreshMode, isRecurring, frequency, nextDueDate, active } = data;

  await dbConnect();

  const task = await Task.findById(params.id);
  if (!task) throw error(404, 'Task not found');

  if (title !== undefined) task.title = title.trim();
  if (description !== undefined) task.description = description?.trim();
  if (assignees !== undefined) task.assignees = assignees;
  if (tags !== undefined) task.tags = tags;
  if (difficulty !== undefined) task.difficulty = difficulty || undefined;
  if (refreshMode !== undefined) task.refreshMode = refreshMode || 'completion';
  if (isRecurring !== undefined) {
    task.isRecurring = isRecurring;
    task.frequency = isRecurring ? frequency : undefined;
  }
  if (nextDueDate !== undefined) task.nextDueDate = new Date(nextDueDate);
  if (active !== undefined) task.active = active;

  await task.save();
  return Response.json({ task });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  await requireAuth(locals);

  await dbConnect();

  const task = await Task.findById(params.id);
  if (!task) throw error(404, 'Task not found');

  // Soft delete
  task.active = false;
  await task.save();

  return Response.json({ success: true });
};
