import { describe, expect, it } from 'vitest';
import { contactsWithNews, worthMentioning } from './news';
import type { NewsItemDTO } from './types';

const n = (id: string, o: Partial<NewsItemDTO>): NewsItemDTO => ({
	_id: id, companyId: 'c', url: `https://x/${id}`, title: id, source: '', publishedAt: '2026-11-20', summary: '', category: 'other',
	relevance: 0.5, mentionedContactIds: [], talkingPoints: [], status: 'new', createdAt: '', ...o
});

describe('worth mentioning', () => {
	it('only new items touching people; mentions first, then relevance, then date', () => {
		const items = [
			n('noPeople', { relevance: 1 }),
			n('seen', { status: 'seen', mentionedContactIds: ['a'] }),
			n('pointHigh', { relevance: 0.9, talkingPoints: [{ contactId: 'a', text: '' }] }),
			n('mentionLow', { relevance: 0.4, mentionedContactIds: ['b'] }),
			n('pointNewer', { relevance: 0.9, publishedAt: '2026-11-28', talkingPoints: [{ contactId: 'b', text: '' }] })
		];
		expect(worthMentioning(items).map((x) => x._id)).toEqual(['mentionLow', 'pointNewer', 'pointHigh']);
		expect(worthMentioning(items, 1)).toHaveLength(1);
	});
	it('people with news', () => {
		expect([...contactsWithNews([n('1', { mentionedContactIds: ['a'], talkingPoints: [{ contactId: 'b', text: '' }] })])].sort()).toEqual(['a', 'b']);
	});
});
