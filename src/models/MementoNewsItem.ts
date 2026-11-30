import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// A news item found by client research. Only the summary and the link are
// kept — never the article's text. Per user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoNewsItemSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoCompany', required: true },
	url: { type: String, required: true, maxlength: 2000 },
	title: { type: String, required: true, maxlength: 500 },
	source: { type: String, default: '', maxlength: 200 },
	publishedAt: { type: String, default: null },
	lang: { type: String, default: '' },
	summary: { type: String, default: '', maxlength: 2000 },
	category: { type: String, default: 'other' },
	relevance: { type: Number, min: 0, max: 1, default: 0 },
	mentionedContactIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact' }],
	talkingPoints: [
		{
			_id: false,
			contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact', required: true },
			text: { type: String, default: '', maxlength: 600 }
		}
	],
	/** 'filtered' = read and judged irrelevant: never shown, only remembered so it isn't read again. */
	status: { type: String, enum: ['new', 'seen', 'dismissed', 'pinned', 'filtered'], default: 'new' }
};
const MementoNewsItemSchema = new mongoose.Schema<MementoDoc>(MementoNewsItemSchemaDef, { timestamps: true });
MementoNewsItemSchema.index({ createdBy: 1, url: 1 }, { unique: true });
MementoNewsItemSchema.index({ createdBy: 1, companyId: 1, createdAt: -1 });
MementoNewsItemSchema.index({ createdBy: 1, mentionedContactIds: 1 });

export const MementoNewsItem = mementoModel('MementoNewsItem', MementoNewsItemSchema);
