import type { BriefRecipeType, RecipeModelType } from '#types/types.ts';
import { isEnglish, toBrief, toEnglishRecipe } from '#lib/js/recipeShapes.ts';
import { isRecipeInSeason, recipeOverlapsMonth } from '#lib/js/seasonRange.ts';

const DB_NAME = 'bocken-recipes';
const DB_VERSION = 4; // v4: English slug index on the full recipes

const STORE_BRIEF = 'recipes_brief';
const STORE_FULL = 'recipes_full';
const STORE_META = 'meta';
const INDEX_EN = 'en_short_name';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
	if (dbPromise) return dbPromise;

	dbPromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onerror = () => reject(request.error);
		request.onsuccess = () => {
			const db = request.result;
			// Verify all stores exist
			if (
				!db.objectStoreNames.contains(STORE_BRIEF) ||
				!db.objectStoreNames.contains(STORE_FULL) ||
				!db.objectStoreNames.contains(STORE_META)
			) {
				// Database is corrupted, delete and retry
				db.close();
				dbPromise = null;
				const deleteRequest = indexedDB.deleteDatabase(DB_NAME);
				deleteRequest.onsuccess = () => {
					openDB().then(resolve).catch(reject);
				};
				deleteRequest.onerror = () => reject(deleteRequest.error);
				return;
			}
			resolve(db);
		};

		request.onupgradeneeded = (event) => {
			const db = (event.target as IDBOpenDBRequest).result;

			// Keep what v3 has: the app may be offline when it first starts after
			// the update, and the recipes are all it can show.
			if (event.oldVersion === 3) {
				request.transaction!.objectStore(STORE_FULL).createIndex(INDEX_EN, 'translations.en.short_name');
				return;
			}

			// Delete old stores if they exist (clean upgrade)
			if (db.objectStoreNames.contains(STORE_BRIEF)) {
				db.deleteObjectStore(STORE_BRIEF);
			}
			if (db.objectStoreNames.contains(STORE_FULL)) {
				db.deleteObjectStore(STORE_FULL);
			}
			if (db.objectStoreNames.contains(STORE_META)) {
				db.deleteObjectStore(STORE_META);
			}

			// Brief recipes store - keyed by short_name for quick lookups.
			// Season membership is now driven by date ranges with movable
			// liturgical anchors that can't be expressed as a static index, so
			// season filtering loads all rows and runs the shared evaluator.
			const briefStore = db.createObjectStore(STORE_BRIEF, { keyPath: 'short_name' });
			briefStore.createIndex('category', 'category', { unique: false });

			// Full recipes store - keyed by short_name
			const fullStore = db.createObjectStore(STORE_FULL, { keyPath: 'short_name' });
			fullStore.createIndex(INDEX_EN, 'translations.en.short_name');

			// Metadata store for sync info
			db.createObjectStore(STORE_META, { keyPath: 'key' });
		};
	});

	return dbPromise;
}

/** The recipe collection's language, as the `[recipeLang]` route param. */
type RecipeLang = string;

/** A listing row as the sync stores it: the German card with the English one in it. */
export type OfflineBrief = BriefRecipeType & {
	/** Null until the translation is approved. */
	en?: BriefRecipeType | null;
	/** Ids of the recipes suggested under each version. */
	related?: { de: string[]; en: string[] };
	/** Rows synced before v4 carry the whole translation instead of `en`. */
	translations?: RecipeModelType['translations'];
};

function localBrief(row: OfflineBrief, lang: RecipeLang): BriefRecipeType | null {
	if (!isEnglish(lang)) return row;
	if (row.en !== undefined) return row.en;
	if (row.translations?.en?.translationStatus !== 'approved') return null;
	return { ...toBrief(row as unknown as RecipeModelType, lang), macros: row.macros };
}

async function getRows(): Promise<OfflineBrief[]> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const request = db.transaction(STORE_BRIEF, 'readonly').objectStore(STORE_BRIEF).getAll();
		request.onerror = () => reject(request.error);
		request.onsuccess = () => resolve(request.result);
	});
}

export async function getAllBriefRecipes(lang: RecipeLang): Promise<BriefRecipeType[]> {
	return (await getRows()).map((row) => localBrief(row, lang)).filter((r): r is BriefRecipeType => r !== null);
}

/**
 * The recipe page's data for a slug of that language, related recipes included,
 * or undefined if it isn't on the device.
 */
export async function getFullRecipe(
	shortName: string,
	lang: RecipeLang
): Promise<(Record<string, unknown> & { related: BriefRecipeType[] }) | undefined> {
	const db = await openDB();
	const raw = await new Promise<RecipeModelType | undefined>((resolve, reject) => {
		const store = db.transaction(STORE_FULL, 'readonly').objectStore(STORE_FULL);
		const request = isEnglish(lang) ? store.index(INDEX_EN).get(shortName) : store.get(shortName);
		request.onerror = () => reject(request.error);
		request.onsuccess = () => resolve(request.result);
	});
	const recipe = raw && (isEnglish(lang) ? toEnglishRecipe(raw) : (raw as unknown as Record<string, unknown>));
	if (!raw || !recipe) return undefined;

	const rows = await getRows();
	const ids = rows.find((r) => r._id === raw._id)?.related?.[isEnglish(lang) ? 'en' : 'de'] ?? [];
	const related = ids
		.map((id) => rows.find((r) => r._id === id))
		.map((row) => (row ? localBrief(row, lang) : null))
		.filter((r): r is BriefRecipeType => r !== null);
	return { ...recipe, related };
}

export async function getBriefRecipesByCategory(category: string, lang: RecipeLang): Promise<BriefRecipeType[]> {
	return (await getAllBriefRecipes(lang)).filter((r) => r.category === category);
}

export async function getBriefRecipesInSeasonOn(date: Date, lang: RecipeLang): Promise<BriefRecipeType[]> {
	return (await getAllBriefRecipes(lang)).filter((r) => isRecipeInSeason(r as any, date));
}

export async function getBriefRecipesOverlappingMonth(month: number, lang: RecipeLang, year: number = new Date().getFullYear()): Promise<BriefRecipeType[]> {
	return (await getAllBriefRecipes(lang)).filter((r) => recipeOverlapsMonth(r as any, month, year));
}

export async function getBriefRecipesByTag(tag: string, lang: RecipeLang): Promise<BriefRecipeType[]> {
	return (await getAllBriefRecipes(lang)).filter((r) => r.tags?.includes(tag));
}

export async function getBriefRecipesByIcon(icon: string, lang: RecipeLang): Promise<BriefRecipeType[]> {
	return (await getAllBriefRecipes(lang)).filter((r) => r.icon === icon);
}

const distinct = (values: (string | undefined)[]): string[] =>
	[...new Set(values.filter((v): v is string => !!v))].sort();

export async function getAllCategories(lang: RecipeLang): Promise<string[]> {
	return distinct((await getAllBriefRecipes(lang)).map((r) => r.category));
}

export async function getAllTags(lang: RecipeLang): Promise<string[]> {
	return distinct((await getAllBriefRecipes(lang)).flatMap((r) => r.tags ?? []));
}

export async function getAllIcons(lang: RecipeLang): Promise<string[]> {
	return distinct((await getAllBriefRecipes(lang)).map((r) => r.icon));
}

export async function saveAllRecipes(
	briefRecipes: OfflineBrief[],
	fullRecipes: RecipeModelType[]
): Promise<void> {
	const db = await openDB();

	// Clear existing data and save new data in a transaction
	return new Promise((resolve, reject) => {
		const tx = db.transaction([STORE_BRIEF, STORE_FULL, STORE_META], 'readwrite');

		tx.onerror = () => reject(tx.error);
		tx.oncomplete = () => resolve();

		// Clear and repopulate brief recipes
		const briefStore = tx.objectStore(STORE_BRIEF);
		briefStore.clear();
		for (const recipe of briefRecipes) {
			briefStore.put(recipe);
		}

		// Clear and repopulate full recipes
		const fullStore = tx.objectStore(STORE_FULL);
		fullStore.clear();
		for (const recipe of fullRecipes) {
			fullStore.put(recipe);
		}

		// Update sync metadata
		const metaStore = tx.objectStore(STORE_META);
		metaStore.put({
			key: 'lastSync',
			value: new Date().toISOString(),
			recipeCount: briefRecipes.length
		});
	});
}

export async function getLastSync(): Promise<{ lastSync: string; recipeCount: number } | null> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_META, 'readonly');
		const store = tx.objectStore(STORE_META);
		const request = store.get('lastSync');

		request.onerror = () => reject(request.error);
		request.onsuccess = () => {
			if (request.result) {
				resolve({
					lastSync: request.result.value,
					recipeCount: request.result.recipeCount
				});
			} else {
				resolve(null);
			}
		};
	});
}

export async function isOfflineDataAvailable(): Promise<boolean> {
	try {
		const syncInfo = await getLastSync();
		return syncInfo !== null && syncInfo.recipeCount > 0;
	} catch {
		return false;
	}
}

export async function clearOfflineData(): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction([STORE_BRIEF, STORE_FULL, STORE_META], 'readwrite');

		tx.onerror = () => reject(tx.error);
		tx.oncomplete = () => resolve();

		tx.objectStore(STORE_BRIEF).clear();
		tx.objectStore(STORE_FULL).clear();
		tx.objectStore(STORE_META).clear();
	});
}

export async function getRecipeCount(): Promise<number> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_BRIEF, 'readonly');
		const store = tx.objectStore(STORE_BRIEF);
		const request = store.count();

		request.onerror = () => reject(request.error);
		request.onsuccess = () => resolve(request.result);
	});
}
