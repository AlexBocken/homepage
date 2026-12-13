/**
 * One shared, reactive "is the page dark?" for Memento's logos, so a wall of
 * forty cards doesn't install forty theme observers.
 */
import { isDarkTheme, onThemeChange } from '#lib/js/darkMode.svelte.ts';

// matchMedia-less environments (jsdom, old webviews) just get the light logo.
const browser = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
let dark = $state(browser ? isDarkTheme() : false);
if (browser) onThemeChange(() => (dark = isDarkTheme()));

export const theme = {
	get dark() {
		return dark;
	}
};
