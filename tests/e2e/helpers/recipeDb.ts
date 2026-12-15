import mongoose from 'mongoose';

/** The `recipes` collection of the test database, for changes "made elsewhere". */
export async function withRecipes<T>(fn: (recipes: mongoose.mongo.Collection) => Promise<T>): Promise<T> {
	const conn = await mongoose.createConnection(process.env.MONGO_URL!).asPromise();
	try {
		return await fn(conn.collection('recipes') as unknown as mongoose.mongo.Collection);
	} finally {
		await conn.close();
	}
}

export const newId = () => new mongoose.Types.ObjectId();

/** A recipe document with one step, in both languages. */
export function recipeDoc(slug: string, step: string, extra: Record<string, unknown> = {}) {
	const now = new Date();
	const steps = [{ name: '', steps: [step] }];
	// The editor refuses to save a recipe without any.
	const ingredients = [{ name: '', list: [{ name: 'Mehl', unit: 'g', amount: '100' }] }];
	return {
		_id: newId(), short_name: slug, name: slug, category: 'Kuchen', icon: '🍫', description: 'Sync-Fixture.',
		tags: ['e2e'], images: [], seasonRanges: [], ingredients, instructions: steps,
		cachedPer100g: null, dateCreated: now, dateModified: now, createdAt: now, updatedAt: now,
		translations: {
			en: { short_name: `${slug}-en`, name: `${slug} en`, category: 'Cake', description: 'Sync fixture.',
				tags: ['e2e'], ingredients, instructions: steps, translationStatus: 'approved' }
		},
		...extra
	};
}
