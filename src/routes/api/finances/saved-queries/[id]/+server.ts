import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { dbConnect } from '#utils/db.ts';
import { FinanceQuery } from '#models/FinanceQuery.ts';

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const user = await requireAuth(locals);
	await dbConnect();
	const res = await FinanceQuery.deleteOne({ _id: params.id, createdBy: user.nickname });
	if (res.deletedCount === 0) throw error(404, 'Not found');
	return Response.json({ ok: true });
};
