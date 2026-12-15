import { browser } from '$app/env';
import { isStandalone } from '#lib/js/standalone.ts';
import { isOfflineDataAvailable, getLastSync, clearOfflineData } from '#lib/offline/db.ts';
import { downloadAllRecipes, refreshRecipes, type SyncResult, type SyncProgress } from '#lib/offline/sync.ts';

const AUTO_SYNC_INTERVAL = 7 * 24 * 60 * 60 * 1000; // 1 week
const LAST_SYNC_KEY = 'bocken-last-sync-time';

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

	// Check if we should auto-sync (online and enough time has passed)
	function shouldAutoSync(): boolean {
		if (!browser || !navigator.onLine) return false;

		const lastSync = localStorage.getItem(LAST_SYNC_KEY);
		if (!lastSync) return true; // Never synced, should sync

		const lastSyncTime = parseInt(lastSync, 10);
		const now = Date.now();
		return now - lastSyncTime >= AUTO_SYNC_INTERVAL;
	}

	// Record sync time
	function recordSyncTime() {
		if (browser) {
			localStorage.setItem(LAST_SYNC_KEY, Date.now().toString());
		}
	}

	// Full sync if it is due, otherwise just the recipes that changed
	async function autoSync() {
		if (!navigator.onLine || state.isSyncing) return;

		if (shouldAutoSync()) {
			console.log('[PWA] Auto-syncing...');
			await store.syncForOffline();
			return;
		}

		// Not due for the pages and images, but recipes are cheap to check.
		state.isSyncing = true;
		try {
			const { recipeCount } = await refreshRecipes();
			state.isOfflineAvailable = recipeCount > 0;
			state.recipeCount = recipeCount;
			state.lastSyncDate = new Date().toISOString();
		} catch (error) {
			// Tried again on the next start, reconnect or hour.
			console.warn('[PWA] Recipe check failed:', error);
		} finally {
			state.isSyncing = false;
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
					this.syncForOffline();
				}
			});

			// Listen for app installed event
			window.addEventListener('appinstalled', () => {
				console.log('[PWA] App installed event received');
				state.isStandalone = true;
				this.syncForOffline();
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

				if (result.success) {
					state.isOfflineAvailable = true;
					state.lastSyncDate = new Date().toISOString();
					state.recipeCount = result.recipeCount;
					recordSyncTime();
				} else {
					state.error = result.error || 'Sync failed';
				}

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
				// Clear sync time so next sync happens immediately
				if (browser) {
					localStorage.removeItem(LAST_SYNC_KEY);
				}
			} catch (error) {
				console.error('Failed to clear offline data:', error);
				state.error = error instanceof Error ? error.message : 'Failed to clear data';
			}
		}
	};

	return store;
}

export const pwaStore = createPWAStore();
