/**
 * The user's favourite recipes as this device last knew them, so that recipe
 * pages don't have to ask the server before they can show. Recipe ids; lists
 * stored by older versions hold slugs. Deleted on logout (logout.ts).
 */
const KEY = 'bocken-favorites';

export function getFavorites(): string[] {
	if (typeof localStorage === 'undefined') return [];
	try {
		const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		return Array.isArray(stored) ? stored : [];
	} catch {
		return [];
	}
}

/** Returns whether the list is a different one now. */
export function setFavorites(ids: string[]): boolean {
	const before = getFavorites();
	if (before.length === ids.length && ids.every((id) => before.includes(id))) return false;
	try {
		localStorage.setItem(KEY, JSON.stringify(ids));
	} catch {
		// Storage full or unavailable
	}
	return true;
}

export function changeFavorite(id: string, favorite: boolean): void {
	const others = getFavorites().filter((f) => f !== id);
	setFavorites(favorite ? [...others, id] : others);
}
