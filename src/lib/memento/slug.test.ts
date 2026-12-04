import { describe, expect, it } from 'vitest';
import { parseParam, shortId, slugOf, slugParam } from './slug';

const ID = '665f1c2ab3e4d5f6a7b8c9d0';

describe('memento pretty urls', () => {
	it('slug plus the last 8 hex of the id', () => {
		expect(shortId(ID)).toBe('a7b8c9d0');
		expect(slugParam(ID, 'Johanna Peterson')).toBe('johanna-peterson-a7b8c9d0');
		expect(slugParam(ID, 'Zürich Versicherung AG')).toBe('zurich-versicherung-ag-a7b8c9d0');
		expect(slugParam(ID, '')).toBe('a7b8c9d0');
		expect(slugParam(ID, null)).toBe('a7b8c9d0');
	});

	it('reads full ids, short ids and stale slugs', () => {
		expect(parseParam(ID)).toEqual({ full: ID });
		expect(parseParam(`old-name-${ID}`)).toEqual({ full: ID });
		expect(parseParam('johanna-peterson-a7b8c9d0')).toEqual({ short: 'a7b8c9d0' });
		expect(parseParam('A7B8C9D0')).toEqual({ short: 'a7b8c9d0' });
		expect(parseParam('johanna-peterson')).toBeNull();
		expect(parseParam('xa7b8c9d0')).toBeNull();
	});

	it('a hex-looking name never swallows the id', () => {
		const p = slugParam(ID, 'Cafe Deadbeef');
		expect(p).toBe('cafe-deadbeef-a7b8c9d0');
		expect(parseParam(p)).toEqual({ short: 'a7b8c9d0' });
		expect(slugOf(p)).toBe('cafe-deadbeef');
		expect(slugOf(`deadbeef-${ID}`)).toBe('deadbeef');
	});
});
