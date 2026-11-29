import mongoose from 'mongoose';

/** Fuzzy date subdocument (see $lib/memento/fuzzyDate). Bounds are ISO days. */
export const FuzzyDateSchema = new mongoose.Schema(
	{
		precision: { type: String, enum: ['day', 'month', 'year', 'range'], required: true },
		start: { type: String, required: true },
		end: { type: String, required: true }
	},
	{ _id: false }
);

/**
 * Register a model once (survives Vite HMR re-evaluating the module).
 * Deliberately NOT generic: resolving mongoose.model()'s overloads against an
 * unconstrained type parameter makes the TypeScript checker run out of memory.
 */
export function mementoModel(name: string, schema: mongoose.Schema<MementoDoc>): mongoose.Model<MementoDoc> {
	// Re-register rather than reuse: when the dev server reloads this module
	// after a schema change, an already-registered model would keep the old
	// schema, and strict mode would silently drop the new fields on every
	// write. In production the module runs once, so this never triggers.
	if (mongoose.models[name]) mongoose.deleteModel(name);
	return mongoose.model<MementoDoc>(name, schema);
}

/**
 * Loose document type for the Memento models. Deliberately not
 * `InferSchemaType`: on schemas this size it makes svelte-check run out of
 * memory. Shape is enforced by the schemas and by $lib/server/memento/repo,
 * which maps every document to a typed DTO.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type MementoDoc = Record<string, any>;
