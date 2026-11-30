// jsdom ships no types; the part Memento's research extraction uses.
declare module 'jsdom' {
	export class JSDOM {
		constructor(html?: string, options?: Record<string, unknown>);
		readonly window: Window & typeof globalThis;
	}
}
