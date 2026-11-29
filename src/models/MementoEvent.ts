import mongoose from 'mongoose';
import { FuzzyDateSchema, mementoModel, type MementoDoc } from './MementoShared';

// Something that happened with one or more of a user's contacts.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoEventSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	title: { type: String, required: true, trim: true, maxlength: 300 },
	type: { type: String, default: 'meeting' },
	description: { type: String, default: '', maxlength: 20000 },
	date: { type: FuzzyDateSchema, default: null },
	location: { type: String, trim: true, default: '', maxlength: 200 },
	companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoCompany', default: null },
	projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoProject', default: null },
	contactIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact' }],
	tags: [{ type: String, trim: true, maxlength: 60 }],
	photos: [{ _id: false, file: { type: String, required: true }, caption: { type: String, default: '', maxlength: 300 } }]
};
const MementoEventSchema = new mongoose.Schema<MementoDoc>(MementoEventSchemaDef, { timestamps: true });
MementoEventSchema.index({ createdBy: 1, contactIds: 1 });
MementoEventSchema.index({ createdBy: 1, companyId: 1 });
MementoEventSchema.index({ createdBy: 1, projectId: 1 });
MementoEventSchema.index({ createdBy: 1, 'photos.file': 1 });

export const MementoEvent = mementoModel(
	'MementoEvent',
	MementoEventSchema
);
