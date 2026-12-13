/**
 * Server half of Memento's pretty URLs (see `#lib/memento/slug.ts`): turn a route
 * param into the record's real id, and heal the URL to its canonical form.
 */
import mongoose from 'mongoose';
import { error, redirect } from '@sveltejs/kit';
import { dbConnect } from '#utils/db.ts';
import { MementoContact } from '#models/MementoContact.ts';
import { MementoCompany } from '#models/MementoCompany.ts';
import { MementoProject } from '#models/MementoProject.ts';
import { contactName } from '#lib/memento/types.ts';
import { parseParam, slugOf, slugParam, SHORT_ID_LEN } from '#lib/memento/slug.ts';
import { slugify } from '#lib/fitness/prettyUrl.ts';

type Lean = Record<string, any>;

const KINDS = {
	contact: {
		model: MementoContact as unknown as mongoose.Model<Lean>,
		label: 'Contact',
		name: (d: Lean) => contactName({ name: { given: d.name?.given ?? '', family: d.name?.family ?? '', display: d.name?.display ?? '' } })
	},
	company: { model: MementoCompany as unknown as mongoose.Model<Lean>, label: 'Company', name: (d: Lean) => String(d.name ?? '') },
	project: { model: MementoProject as unknown as mongoose.Model<Lean>, label: 'Project', name: (d: Lean) => String(d.name ?? '') }
} as const;

export type PrettyKind = keyof typeof KINDS;

/**
 * Resolve `param` to `{ id, canonical }`, or 404. A full ObjectId is looked up
 * directly; a short id is matched against the tail of the user's ids (a
 * collection scan over one user's records, which is small).
 */
export async function resolveParam(kind: PrettyKind, user: string, param: string): Promise<{ id: string; canonical: string }> {
	const { model, label, name } = KINDS[kind];
	const parsed = parseParam(param);
	if (!parsed) throw error(404, `${label} not found`);
	await dbConnect();
	let doc: Lean | null;
	if ('full' in parsed) {
		doc = await model.findOne({ _id: parsed.full, createdBy: user }).select('name').lean();
	} else {
		const hits = await model
			.find({
				createdBy: user,
				$expr: { $eq: [{ $substrCP: [{ $toString: '$_id' }, 24 - SHORT_ID_LEN, SHORT_ID_LEN] }, parsed.short] }
			})
			.select('name')
			.sort({ _id: 1 })
			.lean();
		const want = slugOf(param);
		doc = hits.find((h) => slugify(name(h)) === want) ?? hits[0] ?? null;
	}
	if (!doc) throw error(404, `${label} not found`);
	const id = String(doc._id);
	return { id, canonical: slugParam(id, name(doc)) };
}

/**
 * Resolve the param and, when it isn't already canonical, redirect to the same
 * path with that one segment swapped (so `/…/<param>/edit` heals too). Query
 * string is kept. Returns the real id.
 */
export async function healParam(kind: PrettyKind, user: string, param: string, url: URL): Promise<string> {
	const { id, canonical } = await resolveParam(kind, user, param);
	if (canonical !== param) {
		const path = url.pathname
			.split('/')
			.map((seg) => (safeDecode(seg) === param ? encodeURIComponent(canonical) : seg))
			.join('/');
		redirect(308, path + url.search);
	}
	return id;
}

function safeDecode(s: string): string {
	try {
		return decodeURIComponent(s);
	} catch {
		return s;
	}
}
