import ScrollText from '@lucide/svelte/icons/scroll-text';
import Church from '@lucide/svelte/icons/church';
import Footprints from '@lucide/svelte/icons/footprints';

/**
 * Each Part of the Catechism keeps one accent, on the strip and in the contents
 * alike: Aurora in the light theme, Nord's calmer Frost in the dark one.
 */
const ACCENT: Record<string, string> = {
	prologus: 'var(--color-text-tertiary)',
	p1: 'light-dark(var(--blue), var(--nord8))',
	p2: 'light-dark(var(--orange), var(--nord7))',
	p3: 'light-dark(var(--green), var(--nord9))',
	p4: 'light-dark(var(--purple), var(--nord10))'
};

export const partAccent = (id: string | undefined): string => (id && ACCENT[id]) || 'var(--color-primary)';

/**
 * And one icon: the Creed as a written formula, the liturgy, the walk in
 * Christ's steps. Prayer takes the folded hands the faith nav uses
 * (`PRAYING_HANDS`), which Lucide has no counterpart for.
 */
export const PART_ICON = { p1: ScrollText, p2: Church, p3: Footprints } as const;

export const PRAYING_HANDS =
	'M351.2 4.8c3.2-2 6.6-3.3 10-4.1c4.7-1 9.6-.9 14.1 .1c7.7 1.8 14.8 6.5 19.4 13.6L514.6 194.2c8.8 13.1 13.4 28.6 13.4 44.4v73.5c0 6.9 4.4 13 10.9 15.2l79.2 26.4C631.2 358 640 370.2 640 384v96c0 9.9-4.6 19.3-12.5 25.4s-18.1 8.1-27.7 5.5L431 465.9c-56-14.9-95-65.7-95-123.7V224c0-17.7 14.3-32 32-32s32 14.3 32 32v80c0 8.8 7.2 16 16 16s16-7.2 16-16V219.1c0-7-1.8-13.8-5.3-19.8L340.3 48.1c-1.7-3-2.9-6.1-3.6-9.3c-1-4.7-1-9.6 .1-14.1c1.9-8 6.8-15.2 14.3-19.9zm-62.4 0c7.5 4.6 12.4 11.9 14.3 19.9c1.1 4.6 1.2 9.4 .1 14.1c-.7 3.2-1.9 6.3-3.6 9.3L213.3 199.3c-3.5 6-5.3 12.9-5.3 19.8V304c0 8.8 7.2 16 16 16s16-7.2 16-16V224c0-17.7 14.3-32 32-32s32 14.3 32 32V342.3c0 58-39 108.7-95 123.7l-168.7 45c-9.6 2.6-19.9 .5-27.7-5.5S0 490 0 480V384c0-13.8 8.8-26 21.9-30.4l79.2-26.4c6.5-2.2 10.9-8.3 10.9-15.2V238.5c0-15.8 4.7-31.2 13.4-44.4L245.2 14.5c4.6-7.1 11.7-11.8 19.4-13.6c4.6-1.1 9.4-1.2 14.1-.1c3.5 .8 6.9 2.1 10 4.1z';
