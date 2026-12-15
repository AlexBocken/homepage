/**
 * Leaving nothing personal on the device when someone logs out. The service
 * worker deletes the cached pages itself once the logout went through; this is
 * what only a page can reach.
 */
import { deleteQueuedSessions, flushQueue, getQueuedSessions } from './fitnessQueue';

/** localStorage entries that say something about the person, not the device. */
const PRIVATE_KEYS = ['bocken-favorites', 'memento-offline', 'memento-offline-at'];

/** Delete this person's workouts waiting for upload, and their local settings. */
export async function forgetUser(user: string): Promise<void> {
	await deleteQueuedSessions(user).catch((e) => console.error('Could not clear the workout outbox:', e));
	for (const key of PRIVATE_KEYS) localStorage.removeItem(key);
}

const reachable = () =>
	fetch('/api/ping', { method: 'HEAD', cache: 'no-store' }).then(
		(r) => r.ok,
		() => false
	);

/**
 * Get ready to log `user` out: upload the workouts still waiting, and ask with
 * `confirmLoss` before deleting those that can't be. 'offline' if the server
 * can't be reached, because then logging out wouldn't work either and deleting
 * anything would be for nothing.
 */
export async function prepareLogout(
	user: string,
	confirmLoss: (workouts: number) => Promise<boolean>
): Promise<'ready' | 'cancelled' | 'offline'> {
	if (!(await reachable())) return 'offline';
	let waiting = 0;
	try {
		await flushQueue(user);
		waiting = (await getQueuedSessions(user)).length;
	} catch (e) {
		console.error('Could not read the workout outbox:', e);
	}
	if (waiting > 0 && !(await confirmLoss(waiting))) return 'cancelled';
	await forgetUser(user);
	return 'ready';
}
