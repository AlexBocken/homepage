/**
 * Offline outbox for fitness sessions that failed to POST.
 * Stores them in IndexedDB and flushes when back online.
 */

const DB_NAME = 'fitness-outbox';
const DB_VERSION = 1;
const STORE = 'sessions';

function openDB(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(STORE)) {
				db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

/** Queue a session `owner` recorded for later upload; returns its outbox id. */
export async function queueSession(sessionData: unknown, owner: string | undefined): Promise<number | null> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, 'readwrite');
		const req = tx.objectStore(STORE).add({ data: sessionData, queuedAt: Date.now(), owner });
		tx.oncomplete = () => resolve(typeof req.result === 'number' ? req.result : null);
		tx.onerror = () => reject(tx.error);
	});
}

/**
 * Replace the payload of a session still waiting in the outbox.
 *
 * The completion screen lets a note be written after the workout was saved. When the
 * save went to the outbox instead of the server, the note has to be edited in place
 * there — POSTing it separately would create a second session out of the same workout.
 */
export async function updateQueuedSession(id: number, sessionData: unknown): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, 'readwrite');
		const store = tx.objectStore(STORE);
		const req = store.get(id);
		req.onsuccess = () => {
			const row = req.result;
			// Gone already means it synced while the note was being typed; the note is
			// then simply lost rather than resurrecting a duplicate.
			if (row) store.put({ ...row, data: sessionData });
		};
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

export type QueuedSession = {
	id: number;
	data: unknown;
	queuedAt: number;
	/** Nickname of who recorded it. Missing on entries from before there were owners. */
	owner?: string;
};

async function allQueued(): Promise<QueuedSession[]> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, 'readonly');
		const req = tx.objectStore(STORE).getAll();
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

/** Give entries without an owner to `owner`, so nobody who logs in later gets them. */
async function claimUnowned(owner: string): Promise<void> {
	if (!(await allQueued()).some((e) => !e.owner)) return;
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, 'readwrite');
		const cursor = tx.objectStore(STORE).openCursor();
		cursor.onsuccess = () => {
			const row = cursor.result;
			if (!row) return;
			if (!row.value.owner) row.update({ ...row.value, owner });
			row.continue();
		};
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

/** The sessions `owner` recorded that are not uploaded yet. */
export async function getQueuedSessions(owner: string | undefined): Promise<QueuedSession[]> {
	if (!owner) return [];
	await claimUnowned(owner);
	return (await allQueued()).filter((e) => e.owner === owner);
}

export async function deleteQueuedSessions(owner: string): Promise<void> {
	for (const entry of await getQueuedSessions(owner)) await removeQueuedSession(entry.id);
}

/** Drop a queued session from the outbox (e.g. user deleted it before it synced). */
export async function removeQueuedSession(id: number): Promise<void> {
	const db = await openDB();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, 'readwrite');
		tx.objectStore(STORE).delete(id);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

let flushing: Promise<number> | null = null;

/**
 * Try POSTing the sessions `owner` (who has to be the one logged in) recorded.
 * Returns count of successfully synced. One run at a time: two would upload the
 * same workout twice.
 */
export function flushQueue(owner: string | undefined): Promise<number> {
	return (flushing ??= flush(owner).finally(() => (flushing = null)));
}

async function flush(owner: string | undefined): Promise<number> {
	const sessions = await getQueuedSessions(owner);
	if (sessions.length === 0) return 0;

	let synced = 0;
	for (const entry of sessions) {
		try {
			const res = await fetch('/api/fitness/sessions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(entry.data)
			});
			if (res.ok) {
				await removeQueuedSession(entry.id);
				synced++;
			}
		} catch {
			// Still offline — stop trying
			break;
		}
	}
	return synced;
}
