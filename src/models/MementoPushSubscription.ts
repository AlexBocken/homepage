import mongoose from 'mongoose';
import { mementoModel, type MementoDoc } from './MementoShared';

// A device's web-push subscription, for Memento notifications. Per user.
// Typed as a plain SchemaDefinition: letting mongoose infer a type from this
// literal exhausts the TypeScript checker's memory (svelte-check OOMs).
const MementoPushSubscriptionSchemaDef: mongoose.SchemaDefinition = {
	createdBy: { type: String, required: true },
	endpoint: { type: String, required: true, maxlength: 2000 },
	keys: {
		p256dh: { type: String, required: true, maxlength: 200 },
		auth: { type: String, required: true, maxlength: 100 }
	},
	label: { type: String, default: '', maxlength: 200 }
};
const MementoPushSubscriptionSchema = new mongoose.Schema<MementoDoc>(MementoPushSubscriptionSchemaDef, { timestamps: true });
MementoPushSubscriptionSchema.index({ endpoint: 1 }, { unique: true });
MementoPushSubscriptionSchema.index({ createdBy: 1 });

export const MementoPushSubscription = mementoModel('MementoPushSubscription', MementoPushSubscriptionSchema);
