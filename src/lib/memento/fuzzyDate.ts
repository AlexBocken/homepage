/**
 * Fuzzy dates for Memento: "12 March 2025", "March 2025", "2025" or a range.
 *
 * Every fuzzy date carries explicit `start`/`end` bounds (inclusive ISO days,
 * `YYYY-MM-DD`), whatever precision it was entered at. Filtering and sorting
 * therefore never need to know the precision: "met in 2025" is an overlap test
 * against [start, end], and "March 2025" matches a 2025 filter.
 *
 * Shared by client and server; stored in Mongo as the same strings so range
 * queries are plain lexical comparisons.
 */

export type DatePrecision = 'day' | 'month' | 'year' | 'range';

export interface FuzzyDate {
	precision: DatePrecision;
	/** Inclusive first day, `YYYY-MM-DD`. */
	start: string;
	/** Inclusive last day, `YYYY-MM-DD`. */
	end: string;
}

export const PRECISIONS: DatePrecision[] = ['day', 'month', 'year', 'range'];

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const YEAR_RE = /^(\d{4})$/;

const pad = (n: number) => String(n).padStart(2, '0');

/** Whether `s` is a real calendar day in `YYYY-MM-DD` form. */
export function isIsoDay(s: unknown): s is string {
	if (typeof s !== 'string') return false;
	const m = DAY_RE.exec(s);
	if (!m) return false;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const dt = new Date(Date.UTC(y, mo - 1, d));
	return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function lastDayOfMonth(y: number, m: number): number {
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Build a fuzzy date from form input.
 * - day:   a = `YYYY-MM-DD`
 * - month: a = `YYYY-MM`
 * - year:  a = `YYYY`
 * - range: a, b = `YYYY-MM-DD` (swapped if reversed)
 * Returns null for empty or invalid input.
 */
export function fuzzyFromInput(precision: DatePrecision, a: string, b?: string): FuzzyDate | null {
	a = (a ?? '').trim();
	b = (b ?? '').trim();
	if (!a) return null;
	switch (precision) {
		case 'day':
			return isIsoDay(a) ? { precision, start: a, end: a } : null;
		case 'month': {
			const m = MONTH_RE.exec(a);
			if (!m) return null;
			const y = Number(m[1]);
			const mo = Number(m[2]);
			if (mo < 1 || mo > 12) return null;
			return { precision, start: `${m[1]}-${m[2]}-01`, end: `${m[1]}-${m[2]}-${pad(lastDayOfMonth(y, mo))}` };
		}
		case 'year':
			return YEAR_RE.test(a) ? { precision, start: `${a}-01-01`, end: `${a}-12-31` } : null;
		case 'range': {
			if (!isIsoDay(a)) return null;
			const endDay = b && isIsoDay(b) ? b : a;
			const [s, e] = a <= endDay ? [a, endDay] : [endDay, a];
			return { precision, start: s, end: e };
		}
	}
	return null;
}

/** The form inputs that reproduce a fuzzy date (inverse of fuzzyFromInput). */
export function fuzzyToInput(fd: FuzzyDate | null | undefined): { precision: DatePrecision; a: string; b: string } {
	if (!fd) return { precision: 'day', a: '', b: '' };
	switch (fd.precision) {
		case 'day':
			return { precision: 'day', a: fd.start, b: '' };
		case 'month':
			return { precision: 'month', a: fd.start.slice(0, 7), b: '' };
		case 'year':
			return { precision: 'year', a: fd.start.slice(0, 4), b: '' };
		case 'range':
			return { precision: 'range', a: fd.start, b: fd.end };
	}
}

/**
 * Validate an untrusted value (request body) into a FuzzyDate, or null.
 * Bounds are recomputed from the precision so a client can't send a "month"
 * whose end lies in another year.
 */
export function normalizeFuzzy(raw: unknown): FuzzyDate | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const precision = r.precision as DatePrecision;
	if (!PRECISIONS.includes(precision)) return null;
	const start = typeof r.start === 'string' ? r.start : '';
	const end = typeof r.end === 'string' ? r.end : '';
	if (!isIsoDay(start)) return null;
	switch (precision) {
		case 'day':
			return fuzzyFromInput('day', start);
		case 'month':
			return fuzzyFromInput('month', start.slice(0, 7));
		case 'year':
			return fuzzyFromInput('year', start.slice(0, 4));
		case 'range':
			return fuzzyFromInput('range', start, end);
	}
}

/**
 * Whether a fuzzy date overlaps the inclusive window [from, to]. Either bound
 * may be empty (open). A missing date never matches a bounded window.
 */
export function overlaps(fd: FuzzyDate | null | undefined, from?: string, to?: string): boolean {
	if (!from && !to) return true;
	if (!fd) return false;
	if (from && fd.end < from) return false;
	if (to && fd.start > to) return false;
	return true;
}

/** Newest first; undated last. */
export function compareFuzzyDesc(a: FuzzyDate | null | undefined, b: FuzzyDate | null | undefined): number {
	if (!a && !b) return 0;
	if (!a) return 1;
	if (!b) return -1;
	if (a.end !== b.end) return a.end < b.end ? 1 : -1;
	return a.start < b.start ? 1 : a.start > b.start ? -1 : 0;
}

/** Today as `YYYY-MM-DD` in local time. */
export function todayIso(now = new Date()): string {
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const MONTHS: Record<'de' | 'en', string[]> = {
	de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
	en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

function formatDay(iso: string, lang: 'de' | 'en'): string {
	const [y, m, d] = iso.split('-').map(Number);
	return lang === 'de' ? `${d}. ${MONTHS.de[m - 1]} ${y}` : `${d} ${MONTHS.en[m - 1]} ${y}`;
}

/** Human label at the precision it was entered, e.g. "März 2025". */
export function formatFuzzy(fd: FuzzyDate | null | undefined, lang: 'de' | 'en'): string {
	if (!fd) return '';
	const [y, m] = fd.start.split('-').map(Number);
	switch (fd.precision) {
		case 'day':
			return formatDay(fd.start, lang);
		case 'month':
			return `${MONTHS[lang][m - 1]} ${y}`;
		case 'year':
			return String(y);
		case 'range':
			return fd.start === fd.end ? formatDay(fd.start, lang) : `${formatDay(fd.start, lang)} – ${formatDay(fd.end, lang)}`;
	}
}
