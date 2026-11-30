import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// A company in a user's Memento. Per user — there is no shared company
// directory (it would reveal who knows whom).
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoCompanySchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	name: { type: String, required: true, trim: true, maxlength: 200 },
	aliases: [{ type: String, trim: true, maxlength: 200 }],
	website: { type: String, trim: true, default: '', maxlength: 300 },
	industry: { type: String, trim: true, default: '', maxlength: 120 },
	location: { type: String, trim: true, default: '', maxlength: 200 },
	notes: { type: String, default: '', maxlength: 20000 },
	tags: [{ type: String, trim: true, maxlength: 60 }],
	image: { type: String, default: '' },
	icon: { type: String, default: '' },
	iconDark: { type: String, default: '' },
	/** News research: 'auto' = on while it's the client of an active/proposed project. */
	newsWatch: { type: String, enum: ['auto', 'on', 'off'], default: 'auto' },
	/** Last automatic search for its annual / half-year report (searched at most weekly). */
	reportCheckedAt: { type: Date, default: null }
};
const MementoCompanySchema = new mongoose.Schema<MementoDoc>(MementoCompanySchemaDef, { timestamps: true });
MementoCompanySchema.index({ createdBy: 1, name: 1 });
MementoCompanySchema.index({ createdBy: 1, image: 1 });
MementoCompanySchema.index({ createdBy: 1, icon: 1 });
MementoCompanySchema.index({ createdBy: 1, iconDark: 1 });

export const MementoCompany = mementoModel(
	'MementoCompany',
	MementoCompanySchema
);
