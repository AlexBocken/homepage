import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// One research run (nightly or "research now"), for the log in Settings. Per user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoResearchRunSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	trigger: { type: String, enum: ['manual', 'nightly'], default: 'manual' },
	companyIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'MementoCompany' }],
	status: { type: String, enum: ['running', 'done', 'failed'], default: 'running' },
	startedAt: { type: Date, default: () => new Date() },
	finishedAt: { type: Date, default: null },
	found: { type: Number, default: 0 },
	read: { type: Number, default: 0 },
	kept: { type: Number, default: 0 },
	problems: [{ type: String, maxlength: 500 }]
};
const MementoResearchRunSchema = new mongoose.Schema<MementoDoc>(MementoResearchRunSchemaDef, { timestamps: true });
MementoResearchRunSchema.index({ createdBy: 1, startedAt: -1 });

export const MementoResearchRun = mementoModel('MementoResearchRun', MementoResearchRunSchema);
