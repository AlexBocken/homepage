import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// A to-do about some of a user's contacts ("send Beat the deck"). Per user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoFollowUpSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	title: { type: String, required: true, trim: true, maxlength: 300 },
	contactIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact' }],
	eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoEvent', default: null },
	due: { type: String, default: null },
	done: { type: Boolean, default: false },
	doneAt: { type: String, default: null },
	note: { type: String, default: '', maxlength: 5000 }
};
const MementoFollowUpSchema = new mongoose.Schema<MementoDoc>(MementoFollowUpSchemaDef, { timestamps: true });
MementoFollowUpSchema.index({ createdBy: 1, done: 1, due: 1 });
MementoFollowUpSchema.index({ createdBy: 1, contactIds: 1 });

export const MementoFollowUp = mementoModel('MementoFollowUp', MementoFollowUpSchema);
