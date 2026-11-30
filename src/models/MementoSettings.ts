import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// One settings document per Memento user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoSettingsSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	nudgesEnabled: { type: Boolean, default: true },
	/** Reconnect interval in days by closeness ("1".."5"). */
	intervals: { type: mongoose.Schema.Types.Mixed, default: null },
	/** Client research: nightly run on/off, the hour it runs, summary language. */
	research: {
		enabled: { type: Boolean, default: false },
		hour: { type: Number, min: 0, max: 23, default: 4 },
		lang: { type: String, enum: ['de', 'en'], default: 'de' }
	}
};
const MementoSettingsSchema = new mongoose.Schema<MementoDoc>(MementoSettingsSchemaDef, { timestamps: true });
MementoSettingsSchema.index({ createdBy: 1 }, { unique: true });

export const MementoSettings = mementoModel('MementoSettings', MementoSettingsSchema);
