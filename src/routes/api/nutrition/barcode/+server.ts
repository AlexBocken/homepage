import type { RequestHandler } from './$types';
import { dbConnect } from '#utils/db.ts';
import { OpenFoodFact } from '#models/OpenFoodFact.ts';
import { offPortions } from '#lib/server/offPortions.ts';
import { fetchFromOffApi, cacheOffProduct } from '#lib/server/offLookup.ts';
import { offPer100gToAppUnits } from '#lib/fitness/offUnits.ts';
import { resolveBarcodeOverride } from '#lib/server/barcodeOverrides.ts';

/** GET /api/nutrition/barcode?code=3017620422003 */
export const GET: RequestHandler = async ({ url }) => {
	const code = (url.searchParams.get('code') || '').trim();
	if (!code || code.length < 4) {
		return Response.json({ error: 'Invalid barcode' }, { status: 400 });
	}

	await dbConnect();

	// A mapping wins over OFF entirely — including for codes OFF has never heard
	// of, which is why this runs before both the cache and the live lookup.
	const override = await resolveBarcodeOverride(code);
	if (override) return Response.json(override);

	const doc = await OpenFoodFact.findOne({ barcode: code }).lean();

	if (doc) {
		return Response.json({
			source: 'off',
			id: doc.barcode,
			name: doc.name,
			nameDe: doc.nameDe ?? null,
			brands: doc.brands ?? null,
			category: doc.category ?? null,
			nutriscore: doc.nutriscore ?? null,
			calories: doc.per100g.calories,
			// Stored in OFF's grams-for-everything convention; converted on read.
			per100g: offPer100gToAppUnits(doc.per100g as Record<string, number>),
			portions: offPortions(doc),
		});
	}

	// Fallback: query OFF live API
	const live = await fetchFromOffApi(code);
	if (!live) return Response.json({ error: 'Product not found' }, { status: 404 });

	// Cache under both OFF's canonical code and the code that was scanned.
	await cacheOffProduct(live, code);

	// `per100gRaw` exists only so the cache write above can keep OFF's units — it is
	// not part of what a client consumes.
	const { per100gRaw: _raw, ...response } = live;
	return Response.json(response);
};
