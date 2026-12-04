import { describe, expect, it } from 'vitest';
import { offlineUrls } from './offline';
import { emptyContactInput, type ContactDTO, type MementoIndex } from './types';

describe('offlineUrls', () => {
	it('every detail page and every thumbnail, logos at full size too', () => {
		const contact = { ...emptyContactInput(), _id: 'c1', photos: [{ file: 'a.webp', caption: '', isPrimary: true }], employment: [], projects: [], lastContactAt: null, createdAt: '', updatedAt: '' } as ContactDTO;
		const idx: MementoIndex = {
			contacts: [contact],
			companies: [{ _id: 'co1', name: 'SBB', aliases: [], website: '', industry: '', location: '', notes: '', tags: [], image: '', icon: 'logo.webp', iconDark: '' }],
			projects: [{ _id: 'p1', name: 'X', aliases: [], clientId: null, topics: [], period: null, status: '', location: '', notes: '', me: { involved: false, role: '' } }],
			events: [{ _id: 'e1', title: 'T', type: 'meal', description: '', date: null, location: '', companyId: null, projectId: null, contactIds: ['c1'], tags: [], photos: [{ file: 'ev.webp', caption: '' }] }],
			attributes: []
		};
		const { data, images } = offlineUrls(idx);
		expect(data).toEqual(['/memento/c/c1/__data.json', '/memento/companies/sbb-co1/__data.json', '/memento/projects/x-p1/__data.json', '/memento/events/e1/__data.json']);
		expect(images.sort()).toEqual(
			['/api/memento/photos/a.webp?thumb=1', '/api/memento/photos/logo.webp?thumb=1', '/api/memento/photos/logo.webp', '/api/memento/photos/ev.webp?thumb=1'].sort()
		);
	});
});
