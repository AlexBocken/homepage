import { browser } from '$app/env';
import { isStandalone } from '#lib/js/standalone.ts';
import { invalidate } from '$app/navigation';
import { STORED_RECIPES } from '#lib/offline/recipeData.ts';
import { areRecipesCurrent, isOfflineDataAvailable, getLastSync, clearOfflineData } from '#lib/offline/db.ts';
import { forgetFullSync, lastFullSync } from '#lib/offline/fullSync.ts';
import { registerWorker } from '#lib/offline/workerCache.ts';
import { clearSyncedFiles, downloadAllRecipes, refreshRecipes, type SyncResult, type SyncProgress } from '#lib/offline/sync.ts';

const AUTO_SYNC_INTERVAL = 7 * 24 * 60 * 60 * 1000; // 1 week
/** Least time between two checks for changed recipes while browsing them. */
const RECIPE_CHECK_GAP = 60 * 1000;

type PWAState = {
	isOfflineAvailable: boolean;
	isSyncing: boolean;
	lastSyncDate: string | null;
	recipeCount: number;
	error: string | null;
	isStandalone: boolean;
	isInitialized: boolean;
	syncProgress: SyncProgress | null;
};

function createPWAStore() {
	let state = $state<PWAState>({
		isOfflineAvailable: false,
		isSyncing: false,
		lastSyncDate: null,
		recipeCount: 0,
		error: null,
		isStandalone: false,
		isInitialized: false,
		syncProgress: null
	});

	let initializing: Promise<void> | null = null;
	let autoSyncInterval: ReturnType<typeof setInterval> | null = null;

	/** Is a full sync due: never completed, its caches gone, or a week old? */
	async function fullSyncDue(): Promise<boolean> {
		const last = await lastFullSync().catch(() => null);
		return !last || Date.now() - last >= AUTO_SYNC_INTERVAL;
	}

	// Full sync if it is due, otherwise just the recipes that changed
	async function autoSync() {
		if (!navigator.onLine || state.isSyncing) return;

		if (await fullSyncDue()) {
			console.log('[PWA] Auto-syncing...');
			await store.syncForOffline();
			return;
		}

		// Not due for the pages and images, but recipes are cheap to check.
		await checkRecipes();
	}

	let checking = false;
	let lastCheck = 0;

	/** Get the recipes that changed, and have the open page show them. */
	async function checkRecipes() {
		if (checking || state.isSyncing || !navigator.onLine) return;
		checking = true;
		lastCheck = Date.now();
		try {
			const { recipeCount } = await refreshRecipes((changed) => {
				if (changed) invalidate(STORED_RECIPES);
			});
			state.isOfflineAvailable = recipeCount > 0;
			state.recipeCount = recipeCount;
			state.lastSyncDate = new Date().toISOString();
		} catch (error) {
			// Tried again on the next start, reconnect, hour or recipe page.
			console.warn('[PWA] Recipe check failed:', error);
		} finally {
			checking = false;
		}
	}

	const store = {
		get isOfflineAvailable() {
			return state.isOfflineAvailable;
		},
		get isSyncing() {
			return state.isSyncing;
		},
		get lastSyncDate() {
			return state.lastSyncDate;
		},
		get recipeCount() {
			return state.recipeCount;
		},
		get error() {
			return state.error;
		},
		get isStandalone() {
			return state.isStandalone;
		},
		get isInitialized() {
			return state.isInitialized;
		},
		get syncProgress() {
			return state.syncProgress;
		},

		/**
		 * For recipe pages, which show what is on the device without asking the
		 * server: ask now, unless that was a moment ago and nothing was edited.
		 */
		async recipesShown() {
			if (!state.isStandalone) return;
			if (Date.now() - lastCheck < RECIPE_CHECK_GAP && (await areRecipesCurrent().catch(() => false))) return;
			await checkRecipes();
		},

		/** Called by the root layout and by every component that shows the state. */
		initialize(): Promise<void> {
			return (initializing ??= this.start());
		},

		async start() {
			if (!browser) return;

			state.isStandalone = isStandalone();
			await this.checkAvailability();

			// Listen for display mode changes (e.g., when installed)
			const standaloneQuery = window.matchMedia('(display-mode: standalone)');
			standaloneQuery.addEventListener('change', (e) => {
				state.isStandalone = e.matches;
				if (e.matches) {
					// Just became standalone (installed), trigger initial sync
					console.log('[PWA] App installed, starting initial sync...');
					registerWorker();
					this.startAutoSync();
					this.syncForOffline();
				}
			});

			// Start auto-sync if in standalone mode
			if (state.isStandalone) {
				this.startAutoSync();
				autoSync();
			}

			// Listen for online/offline events
			window.addEventListener('online', () => {
				if (state.isStandalone) autoSync();
			});

			state.isInitialized = true;
		},

		startAutoSync() {
			if (autoSyncInterval) return; // Already running

			// Hourly: changed recipes, and everything else once AUTO_SYNC_INTERVAL
			// has elapsed since the last full sync.
			autoSyncInterval = setInterval(() => {
				autoSync();
			}, 60 * 60 * 1000);

			console.log('[PWA] Auto-sync enabled');
		},

		stopAutoSync() {
			if (autoSyncInterval) {
				clearInterval(autoSyncInterval);
				autoSyncInterval = null;
				console.log('[PWA] Auto-sync disabled');
			}
		},

		async checkAvailability() {
			try {
				const available = await isOfflineDataAvailable();
				state.isOfflineAvailable = available;

				if (available) {
					const syncInfo = await getLastSync();
					if (syncInfo) {
						state.lastSyncDate = syncInfo.lastSync;
						state.recipeCount = syncInfo.recipeCount;
					}
				}
			} catch (error) {
				console.error('Failed to check offline availability:', error);
				state.isOfflineAvailable = false;
			}
		},

		async syncForOffline(fetchFn: typeof fetch = fetch): Promise<SyncResult> {
			if (state.isSyncing) {
				return { success: false, recipeCount: 0, error: 'Sync already in progress' };
			}

			state.isSyncing = true;
			state.error = null;
			state.syncProgress = null;

			try {
				const result = await downloadAllRecipes(fetchFn, (progress) => {
					state.syncProgress = progress;
				});

				if (result.recipeCount > 0) {
					state.isOfflineAvailable = true;
					state.recipeCount = result.recipeCount;
				}
				if (result.success) state.lastSyncDate = new Date().toISOString();
				else state.error = result.error || 'Sync failed';

				return result;
			} finally {
				state.isSyncing = false;
				state.syncProgress = null;
			}
		},

		async clearOfflineData() {
			try {
				await clearOfflineData();
				state.isOfflineAvailable = false;
				state.lastSyncDate = null;
				state.recipeCount = 0;
				state.error = null;
				// So that the next sync happens immediately
				await forgetFullSync();
				await clearSyncedFiles();
			} catch (error) {
				console.error('Failed to clear offline data:', error);
				state.error = error instanceof Error ? error.message : 'Failed to clear data';
			}
		}
	};

	return store;
}

export const pwaStore = createPWAStore();
