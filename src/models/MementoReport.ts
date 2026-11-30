import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// An annual or half-year report of a company, read by the local model into a
// short brief. Every fact keeps the page it came from and was checked against
// that page's text. The PDF itself is stored only when the user uploaded it;
// a found report is read from its link and only the brief is kept. Per user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const fact = {
	_id: false,
	kind: { type: String, enum: ['figure', 'strategy', 'outlook', 'relevant', 'risk', 'leadership'], required: true },
	text: { type: String, default: '', maxlength: 600 },
	label: { type: String, default: '', maxlength: 120 },
	value: { type: String, default: '', maxlength: 80 },
	change: { type: String, default: '', maxlength: 80 },
	name: { type: String, default: '', maxlength: 120 },
	role: { type: String, default: '', maxlength: 160 },
	contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact', default: null },
	page: { type: Number, default: 0 }
};
const MementoReportSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoCompany', required: true },
	kind: { type: String, enum: ['annual', 'interim'], default: 'annual' },
	/** The business year the report covers (published the year after, for annual reports). */
	year: { type: Number, required: true },
	title: { type: String, default: '', maxlength: 500 },
	/** Where it was found / pasted from; '' for an uploaded file. */
	url: { type: String, default: '', maxlength: 2000 },
	/** The stored PDF for an uploaded report. */
	file: { type: String, default: '' },
	/**
	 * suggested: found automatically, waiting for "read it" · queued/reading ·
	 * ready · failed · dismissed ("not this one" — never suggested again).
	 */
	status: { type: String, enum: ['suggested', 'queued', 'reading', 'ready', 'failed', 'dismissed'], default: 'queued' },
	lang: { type: String, default: '' },
	pages: { type: Number, default: 0 },
	progress: { done: { type: Number, default: 0 }, total: { type: Number, default: 0 } },
	summary: { type: String, default: '', maxlength: 2000 },
	facts: [fact],
	talkingPoints: [
		{
			_id: false,
			contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'MementoContact', required: true },
			text: { type: String, default: '', maxlength: 600 }
		}
	],
	problems: [{ type: String, maxlength: 500 }],
	startedAt: { type: Date, default: null },
	readAt: { type: Date, default: null }
};
const MementoReportSchema = new mongoose.Schema<MementoDoc>(MementoReportSchemaDef, { timestamps: true });
MementoReportSchema.index({ createdBy: 1, companyId: 1, kind: 1, year: -1 });
MementoReportSchema.index({ createdBy: 1, status: 1 });

export const MementoReport = mementoModel('MementoReport', MementoReportSchema);
