import mongoose from 'mongoose';
import { FuzzyDateSchema, mementoModel, type MementoDoc } from './MementoShared';

// A project / engagement in a user's Memento. Per user, like everything else;
// who was on it lives on the contacts (`projects[]`), as jobs do.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoProjectSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	name: { type: String, required: true, trim: true, maxlength: 200 },
	aliases: [{ type: String, trim: true, maxlength: 200 }],
	clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoCompany', default: null },
	topics: [{ type: String, trim: true, maxlength: 60 }],
	period: { type: FuzzyDateSchema, default: null },
	status: { type: String, default: '' },
	location: { type: String, trim: true, default: '', maxlength: 200 },
	notes: { type: String, default: '', maxlength: 20000 },
	me: {
		involved: { type: Boolean, default: false },
		role: { type: String, trim: true, default: '', maxlength: 200 }
	}
};
const MementoProjectSchema = new mongoose.Schema<MementoDoc>(MementoProjectSchemaDef, { timestamps: true });
MementoProjectSchema.index({ createdBy: 1, name: 1 });
MementoProjectSchema.index({ createdBy: 1, clientId: 1 });

export const MementoProject = mementoModel('MementoProject', MementoProjectSchema);
