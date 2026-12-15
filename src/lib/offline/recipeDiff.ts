import type { RecipeModelType } from '#types/types.ts';
import type { OfflineBrief } from './db';

/** Per recipe id: hash of its listing card, hash of its page. */
export type OfflineHashes = Record<string, [brief: string, full: string]>;

/** The answer of POST /api/rezepte/offline-db. */
export type RecipeChanges = {
	brief: OfflineBrief[];
	full: RecipeModelType[];
	removed: string[];
	hashes: OfflineHashes;
};
