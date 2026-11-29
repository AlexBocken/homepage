import { describe, expect, it } from 'vitest';
import { compareFuzzyDesc, formatFuzzy, fuzzyFromInput, fuzzyToInput, normalizeFuzzy, overlaps } from './fuzzyDate';

describe('fuzzyFromInput', () => {
	it('expands each precision to inclusive bounds', () => {
		expect(fuzzyFromInput('day', '2025-03-12')).toEqual({ precision: 'day', start: '2025-03-12', end: '2025-03-12' });
		expect(fuzzyFromInput('month', '2024-02')).toEqual({ precision: 'month', start: '2024-02-01', end: '2024-02-29' });
		expect(fuzzyFromInput('month', '2025-02')?.end).toBe('2025-02-28');
		expect(fuzzyFromInput('year', '2025')).toEqual({ precision: 'year', start: '2025-01-01', end: '2025-12-31' });
		expect(fuzzyFromInput('range', '2025-05-10', '2025-05-01')).toEqual({
			precision: 'range',
			start: '2025-05-01',
			end: '2025-05-10'
		});
	});
	it('rejects invalid input', () => {
		expect(fuzzyFromInput('day', '2025-02-30')).toBeNull();
		expect(fuzzyFromInput('month', '2025-13')).toBeNull();
		expect(fuzzyFromInput('year', '25')).toBeNull();
		expect(fuzzyFromInput('day', '')).toBeNull();
	});
	it('round-trips through fuzzyToInput', () => {
		for (const [p, a, b] of [
			['day', '2025-03-12', ''],
			['month', '2025-03', ''],
			['year', '2025', ''],
			['range', '2025-03-01', '2025-03-04']
		] as const) {
			const i = fuzzyToInput(fuzzyFromInput(p, a, b));
			expect(i).toEqual({ precision: p, a, b });
		}
	});
});

describe('normalizeFuzzy', () => {
	it('recomputes bounds from precision, ignoring a forged end', () => {
		expect(normalizeFuzzy({ precision: 'month', start: '2025-03-01', end: '2030-01-01' })).toEqual({
			precision: 'month',
			start: '2025-03-01',
			end: '2025-03-31'
		});
	});
	it('rejects junk', () => {
		expect(normalizeFuzzy(null)).toBeNull();
		expect(normalizeFuzzy({ precision: 'week', start: '2025-01-01' })).toBeNull();
		expect(normalizeFuzzy({ precision: 'day', start: 'yesterday' })).toBeNull();
	});
});

describe('overlaps', () => {
	const march = fuzzyFromInput('month', '2025-03');
	it('matches a coarser or finer window', () => {
		expect(overlaps(march, '2025-01-01', '2025-12-31')).toBe(true);
		expect(overlaps(march, '2025-03-15', '2025-03-15')).toBe(true);
		expect(overlaps(march, '2025-04-01', '')).toBe(false);
		expect(overlaps(march, '', '2025-02-28')).toBe(false);
	});
	it('an open window matches everything, a bounded one never matches undated', () => {
		expect(overlaps(null)).toBe(true);
		expect(overlaps(null, '2025-01-01')).toBe(false);
	});
});

describe('ordering and formatting', () => {
	it('sorts newest first, undated last', () => {
		const a = fuzzyFromInput('year', '2023');
		const b = fuzzyFromInput('day', '2024-06-01');
		expect([a, null, b].sort(compareFuzzyDesc)).toEqual([b, a, null]);
	});
	it('formats at entered precision', () => {
		expect(formatFuzzy(fuzzyFromInput('month', '2025-03'), 'de')).toBe('März 2025');
		expect(formatFuzzy(fuzzyFromInput('day', '2025-03-12'), 'en')).toBe('12 March 2025');
		expect(formatFuzzy(fuzzyFromInput('year', '2025'), 'en')).toBe('2025');
	});
});
