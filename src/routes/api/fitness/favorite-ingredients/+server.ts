import type { RequestHandler } from './$types';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { dbConnect } from '#utils/db.ts';
import { FavoriteIngredient } from '#models/FavoriteIngredient.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const user = await requireAuth(locals);
	await dbConnect();

	const favorites = await FavoriteIngredient.find({ createdBy: user.nickname }).lean();
	return Response.json({ favorites });
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = await requireAuth(locals);
	const { source, sourceId, name } = await request.json();

	if (!source || !sourceId || !name) {
		return Response.json({ error: 'source, sourceId, and name are required' }, { status: 400 });
	}
	if (!['bls', 'usda', 'off', 'recipe', 'custom'].includes(source)) {
		return Response.json({ error: 'source must be "bls", "usda", "off", "recipe", or "custom"' }, { status: 400 });
	}

	await dbConnect();

	await FavoriteIngredient.findOneAndUpdate(
		{ createdBy: user.nickname, source, sourceId: String(sourceId) },
		{ createdBy: user.nickname, source, sourceId: String(sourceId), name },
		{ upsert: true, returnDocument: 'after' }
	);

	return Response.json({ ok: true }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
	const user = await requireAuth(locals);
	const { source, sourceId } = await request.json();

	if (!source || !sourceId) {
		return Response.json({ error: 'source and sourceId are required' }, { status: 400 });
	}

	await dbConnect();

	await FavoriteIngredient.deleteOne({
		createdBy: user.nickname,
		source,
		sourceId: String(sourceId),
	});

	return Response.json({ ok: true });
};
