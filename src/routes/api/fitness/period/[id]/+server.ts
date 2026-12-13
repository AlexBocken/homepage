import type { RequestHandler } from './$types';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { dbConnect } from '#utils/db.ts';
import { PeriodEntry } from '#models/PeriodEntry.ts';
import { canEditPeriodCalendar } from '#lib/server/periodAccess.ts';
import { assertObjectId } from '#lib/server/ownedResource.ts';

/** PUT: Update a period entry (e.g. set endDate to end an ongoing period) */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
	const user = await requireAuth(locals);
	await dbConnect();

	assertObjectId(params.id, 'period ID');

	const existing = await PeriodEntry.findById(params.id);
	if (!existing) {
		return Response.json({ error: 'Period entry not found' }, { status: 404 });
	}
	if (!(await canEditPeriodCalendar(user.nickname, existing.createdBy))) {
		return Response.json({ error: 'Not allowed to edit this calendar' }, { status: 403 });
	}

	const data = await request.json();
	if (data.startDate !== undefined) existing.startDate = new Date(data.startDate);
	if (data.endDate !== undefined) existing.endDate = data.endDate ? new Date(data.endDate) : null;
	await existing.save();

	return Response.json({ entry: existing });
};

/** DELETE: Remove a period entry */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const user = await requireAuth(locals);
	await dbConnect();

	assertObjectId(params.id, 'period ID');

	const entry = await PeriodEntry.findById(params.id);
	if (!entry) {
		return Response.json({ error: 'Period entry not found' }, { status: 404 });
	}
	if (!(await canEditPeriodCalendar(user.nickname, entry.createdBy))) {
		return Response.json({ error: 'Not allowed to edit this calendar' }, { status: 403 });
	}

	await entry.deleteOne();
	return Response.json({ message: 'Period entry deleted' });
};
