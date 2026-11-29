import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// A user-defined contact attribute ("Industry", "Dietary"…). Per user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoAttributeDefSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	label: { type: String, required: true, trim: true, maxlength: 80 },
	kind: { type: String, enum: ['text', 'select', 'multiselect'], default: 'text' },
	options: [{ type: String, trim: true, maxlength: 80 }]
};
const MementoAttributeDefSchema = new mongoose.Schema<MementoDoc>(MementoAttributeDefSchemaDef, { timestamps: true });
MementoAttributeDefSchema.index({ createdBy: 1, label: 1 });

export const MementoAttributeDef = mementoModel(
	'MementoAttributeDef',
	MementoAttributeDefSchema
);
