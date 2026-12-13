/**
 * Memento i18n. Tables in `#lib/i18n/memento/{de,en}.ts`; URLs stay
 * language-agnostic and the language is the site-wide preference
 * (`languageStore`), as in the finances section.
 */
import { de } from '#lib/i18n/memento/de.ts';
import { en } from '#lib/i18n/memento/en.ts';

export const m = { de, en } as const;
export type MementoLang = keyof typeof m;
export type MementoKey = keyof typeof de;

export function mementoLang(lang: string | undefined): MementoLang {
	return lang === 'en' ? 'en' : 'de';
}

/** Look up a prefixed enum label, e.g. enumLabel(t, 'rel_', 'client'). Falls back to the raw value. */
export function enumLabel(t: Record<MementoKey, string>, prefix: string, value: string | null | undefined): string {
	if (!value) return '';
	return (t as Record<string, string>)[prefix + value] ?? value;
}
