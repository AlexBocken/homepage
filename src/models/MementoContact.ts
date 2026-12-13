import mongoose from 'mongoose';
import { FuzzyDateSchema, mementoModel, type MementoDoc } from './MementoShared';

// A person in a user's Memento. Every document is private to `createdBy`; all
// access goes through #lib/server/memento/repo, which scopes on it.
const s = (extra: Record<string, unknown> = {}) => ({ type: String, trim: true, default: '', ...extra });

// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoContactSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	name: {
		given: s({ maxlength: 120 }),
		family: s({ maxlength: 120 }),
		display: s({ maxlength: 200 })
	},
	aliases: [{ type: String, trim: true, maxlength: 120 }],
	pronunciation: s({ maxlength: 200 }),
	photos: [
		{
			_id: false,
			file: { type: String, required: true },
			caption: s({ maxlength: 300 }),
			isPrimary: { type: Boolean, default: false }
		}
	],
	employment: [
		{
			_id: false,
			companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoCompany', required: true },
			role: s({ maxlength: 200 }),
			from: { type: FuzzyDateSchema, default: null },
			to: { type: FuzzyDateSchema, default: null },
			ended: { type: Boolean, default: false },
			reportsTo: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact', default: null },
			dottedTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact' }],
			level: s()
		}
	],
	projects: [
		{
			_id: false,
			projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoProject', required: true },
			role: s({ maxlength: 200 }),
			side: { type: String, enum: ['firm', 'client', 'partner'], default: 'firm' }
		}
	],
	links: [
		{
			_id: false,
			contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact', required: true },
			kind: { type: String, enum: ['works_with', 'partner', 'family', 'friend', 'other'], default: 'other' },
			note: s({ maxlength: 200 })
		}
	],
	channels: [
		{
			_id: false,
			kind: { type: String, enum: ['email', 'phone', 'url', 'address'], required: true },
			value: s({ maxlength: 500 }),
			label: s({ maxlength: 60 })
		}
	],
	linkedinUrl: s({ maxlength: 300 }),
	met: {
		date: { type: FuzzyDateSchema, default: null },
		place: s({ maxlength: 200 }),
		occasion: s({ maxlength: 300 }),
		introducedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact', default: null }
	},
	relationshipType: s(),
	closeness: { type: Number, min: 1, max: 5, default: null },
	status: s(),
	location: { city: s({ maxlength: 120 }), country: s({ maxlength: 120 }) },
	nationality: [{ type: String, trim: true, maxlength: 80 }],
	languages: [{ type: String, trim: true, maxlength: 80 }],
	appearance: {
		ageRange: s(),
		height: s(),
		build: s(),
		hair: s({ maxlength: 120 }),
		eyes: s({ maxlength: 120 }),
		glasses: s(),
		facialHair: s({ maxlength: 120 }),
		recogniseBy: s({ maxlength: 500 })
	},
	custom: [
		{
			_id: false,
			defId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoAttributeDef', required: true },
			value: { type: mongoose.Schema.Types.Mixed }
		}
	],
	tags: [{ type: String, trim: true, maxlength: 60 }],
	notes: s({ maxlength: 20000 }),
	dates: [
		{
			_id: false,
			kind: { type: String, enum: ['birthday', 'anniversary', 'other'], required: true },
			label: s({ maxlength: 120 }),
			month: { type: Number, min: 1, max: 12, required: true },
			day: { type: Number, min: 1, max: 31, required: true },
			year: { type: Number, default: null }
		}
	],
	nudge: {
		enabled: { type: Boolean, default: true },
		intervalDays: { type: Number, min: 1, default: null },
		snoozedUntil: { type: String, default: null }
	},
	lastContactAt: { type: String, default: null },
	archived: { type: Boolean, default: false },
	stub: { type: Boolean, default: false }
};
const MementoContactSchema = new mongoose.Schema<MementoDoc>(MementoContactSchemaDef, { timestamps: true });

MementoContactSchema.index({ createdBy: 1, archived: 1 });
MementoContactSchema.index({ createdBy: 1, 'employment.companyId': 1 });
MementoContactSchema.index({ createdBy: 1, 'photos.file': 1 });
MementoContactSchema.index({ createdBy: 1, 'projects.projectId': 1 });
MementoContactSchema.index({ createdBy: 1, 'employment.reportsTo': 1 });
MementoContactSchema.index({ createdBy: 1, 'links.contactId': 1 });
// Dedupe key for LinkedIn imports, unique per user (empty = not set).
MementoContactSchema.index(
	{ createdBy: 1, linkedinUrl: 1 },
	{ unique: true, partialFilterExpression: { linkedinUrl: { $type: 'string', $gt: '' } } }
);

export const MementoContact = mementoModel(
	'MementoContact',
	MementoContactSchema
);
