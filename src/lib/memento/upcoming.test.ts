import { describe, expect, it } from 'vitest';
import { upcomingDates } from './upcoming';
import { attrSlug, buildDocs, emptyFilters, search } from './search';
import { parseQuery } from './query';
import { CONTACT_SCHEMA } from './schemas';
import { defaultSettings, emptyContactInput, isOverdue, overdueDays, type ContactDTO } from './types';

const p = (id: string, over: Partial<ContactDTO> = {}) =>
	({ ...emptyContactInput(), _id: id, name: { given: id, family: '', display: '' }, photos: [], employment: [], projects: [], lastContactAt: null, createdAt: '2020-01-01T00:00:00Z', updatedAt: '', ...over }) as ContactDTO;
const now = new Date('2026-11-29T10:00:00Z');

describe('upcomingDates', () => {
	it('lists the next 30 days, soonest first, with ages; skips archived and placeholders', () => {
		const list = upcomingDates(
			[
				p('lena', { dates: [{ kind: 'birthday', label: '', month: 12, day: 14, year: 1990 }] }),
				p('tim', { dates: [{ kind: 'birthday', label: '', month: 11, day: 29, year: null }] }),
				p('new-year', { dates: [{ kind: 'anniversary', label: 'Wedding', month: 1, day: 2, year: 2020 }] }),
				p('far', { dates: [{ kind: 'birthday', label: '', month: 3, day: 1, year: null }] }),
				p('gone', { archived: true, dates: [{ kind: 'birthday', label: '', month: 12, day: 1, year: null }] }),
				p('stub', { stub: true, dates: [{ kind: 'birthday', label: '', month: 12, day: 1, year: null }] })
			],
			now
		);
		// Jan 2 is 34 days away: outside the window.
		expect(list.map((d) => [d.contact._id, d.inDays, d.years])).toEqual([
			['tim', 0, null],
			['lena', 15, 36]
		]);
		expect(upcomingDates([p('ny', { dates: [{ kind: 'anniversary', label: 'Wedding', month: 1, day: 2, year: 2020 }] })], now, 40)[0]).toMatchObject({ inDays: 34, years: 7 });
	});
});

describe('overdue', () => {
	const base = { closeness: 5, lastContactAt: '2026-08-01' } as const; // 120 days ago
	it('uses the closeness table from settings, the per-contact override, and snooze', () => {
		expect(isOverdue(p('a', base), now)).toBe(true); // default 60 days
		expect(overdueDays(p('a', base), now)).toBe(60);
		const lenient = { ...defaultSettings(), intervals: { ...defaultSettings().intervals, 5: 200 } };
		expect(isOverdue(p('a', base), now, lenient)).toBe(false);
		expect(isOverdue(p('a', { ...base, nudge: { enabled: true, intervalDays: 365 } }), now)).toBe(false);
		expect(isOverdue(p('a', { ...base, nudge: { enabled: true, intervalDays: null, snoozedUntil: '2026-12-31' } }), now)).toBe(false);
		expect(isOverdue(p('a', { ...base, nudge: { enabled: true, intervalDays: null, snoozedUntil: '2026-11-01' } }), now)).toBe(true);
	});
	it('the global switch, per-contact switch and placeholders turn it off', () => {
		expect(overdueDays(p('a', base), now, { ...defaultSettings(), nudgesEnabled: false })).toBeNull();
		expect(overdueDays(p('a', { ...base, nudge: { enabled: false, intervalDays: null } }), now)).toBeNull();
		expect(overdueDays(p('a', { ...base, stub: true }), now)).toBeNull();
	});
});

describe('linked:', () => {
	it('finds connections from either side', () => {
		const contacts = [p('anna', { links: [{ contactId: 'ben', kind: 'partner', note: 'husband' }] }), p('ben'), p('carl')];
		const index = { contacts, companies: [], projects: [], events: [], attributes: [] };
		const docs = buildDocs(index);
		const q = (s: string) => search(docs, { ...emptyFilters(), q: s }, now, parseQuery(s, CONTACT_SCHEMA, [].map(attrSlug))).map((h) => h.doc.contact._id).sort();
		expect(q('linked:ben')).toEqual(['anna']);
		expect(q('linked:anna')).toEqual(['ben']);
		expect(q('linked:carl')).toEqual([]);
	});
});
