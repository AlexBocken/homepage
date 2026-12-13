import type { RequestHandler } from './$types';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { dbConnect } from '#utils/db.ts';
import { PeriodEntry } from '#models/PeriodEntry.ts';
import { canEditPeriodCalendar } from '#lib/server/periodAccess.ts';

/** GET: List period entries (most recent first) */
export const GET: RequestHandler = async ({ url, locals }) => {
	const user = await requireAuth(locals);
	await dbConnect();

	const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100);
	const entries = await PeriodEntry.find({ createdBy: user.nickname })
		.sort({ startDate: -1 })
		.limit(limit)
		.lean();

	return Response.json({ entries });
};

/** POST: Start a new period (or create a completed one with startDate + endDate) */
export const POST: RequestHandler = async ({ request, locals }) => {
	const user = await requireAuth(locals);
	await dbConnect();

	const data = await request.json();
	const { startDate, endDate, owner } = data;

	if (!startDate) {
		return Response.json({ error: 'startDate is required' }, { status: 400 });
	}

	const start = new Date(startDate);
	if (isNaN(start.getTime())) {
		return Response.json({ error: 'Invalid startDate' }, { status: 400 });
	}

	// Target calendar: own by default, or a calendar shared with this user.
	const targetOwner = owner || user.nickname;
	if (targetOwner.toLowerCase() !== user.nickname.toLowerCase()) {
		if (!(await canEditPeriodCalendar(user.nickname, targetOwner))) {
			return Response.json({ error: 'Not allowed to edit this calendar' }, { status: 403 });
		}
	}

	// Check no ongoing period exists (endDate is null)
	if (!endDate) {
		const ongoing = await PeriodEntry.findOne({
			createdBy: targetOwner,
			endDate: null
		});
		if (ongoing) {
			return Response.json({ error: 'An ongoing period already exists. End it first.' }, { status: 409 });
		}
	}

	const entry = await PeriodEntry.create({
		startDate: start,
		endDate: endDate ? new Date(endDate) : undefined,
		createdBy: targetOwner
	});

	return Response.json({ entry }, { status: 201 });
};
