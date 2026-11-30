import { describe, expect, it } from 'vitest';
import { linkedinFromText, linkedinRange, nameFromSlug, parseQuickAdd, splitHeadline } from './quickadd';

const q = (o: Record<string, string>) => parseQuickAdd(new URLSearchParams(o));

describe('quick add', () => {
	it('finds and normalises profile links', () => {
		expect(linkedinFromText('see https://ch.linkedin.com/in/Lena-Brunner-1a2b3c?utm=x')).toBe('https://www.linkedin.com/in/lena-brunner-1a2b3c');
		expect(linkedinFromText('https://www.linkedin.com/company/sbb')).toBe('');
	});
	it('names from slugs, dropping the id', () => {
		expect(nameFromSlug('https://www.linkedin.com/in/lena-brunner-1a2b3c4d')).toBe('Lena Brunner');
		expect(nameFromSlug('https://www.linkedin.com/in/beat-zimmermann')).toBe('Beat Zimmermann');
	});
	it('headlines into role and company', () => {
		expect(splitHeadline('Head of IAM at SBB | Zero Trust')).toEqual({ role: 'Head of IAM', companyName: 'SBB' });
		expect(splitHeadline('CISO bei Swisscom')).toEqual({ role: 'CISO', companyName: 'Swisscom' });
		expect(splitHeadline('Cyber security | IAM')).toEqual({ role: 'Cyber security', companyName: '' });
	});
	it('a share from the LinkedIn app', () => {
		expect(q({ text: "Check out Lena Brunner's profile on LinkedIn https://www.linkedin.com/in/lena-brunner-1a2b3c" })).toEqual({
			linkedinUrl: 'https://www.linkedin.com/in/lena-brunner-1a2b3c',
			given: 'Lena',
			family: 'Brunner',
			role: '',
			companyName: '',
			ended: false,
			photoUrl: '',
			jobs: []
		});
		expect(q({ title: '(3) Beat Zimmermann | LinkedIn', url: 'https://www.linkedin.com/in/bzimmermann' })).toMatchObject({ given: 'Beat', family: 'Zimmermann' });
	});
	it('the bookmarklet', () => {
		expect(q({ linkedin: 'https://www.linkedin.com/in/x-y-77', name: 'Anna Maria Roth', role: 'Professor at ETH Zürich' })).toEqual({
			linkedinUrl: 'https://www.linkedin.com/in/x-y-77',
			given: 'Anna Maria',
			family: 'Roth',
			role: 'Professor',
			companyName: 'ETH Zürich',
			ended: false,
			photoUrl: '',
			jobs: []
		});
		// The new bookmarklet: position and company from Experience win over a slogan headline.
		expect(
			q({ linkedin: 'https://www.linkedin.com/in/lena', name: 'Lena Brunner', headline: 'Making identity simple | Zero Trust', position: 'Head of IAM', company: 'SBB CFF FFS', photo: 'https://media.licdn.com/dms/image/v2/abc/profile-displayphoto-shrink_400_400/0?e=1&t=x' })
		).toMatchObject({ role: 'Head of IAM', companyName: 'SBB CFF FFS', photoUrl: 'https://media.licdn.com/dms/image/v2/abc/profile-displayphoto-shrink_400_400/0?e=1&t=x' });
	});
	it('LinkedIn date ranges', () => {
		expect(linkedinRange('Jul 2019 - Jul 2026 · 7 yrs 1 mo')).toEqual({
			from: { precision: 'month', start: '2019-07-01', end: '2019-07-31' },
			to: { precision: 'month', start: '2026-07-01', end: '2026-07-31' },
			ended: true
		});
		expect(linkedinRange('Mar 2022 - Present · 4 yrs 9 mos')).toMatchObject({ from: { start: '2022-03-01' }, to: null, ended: false });
		expect(linkedinRange('März 2022 – heute · 4 Jahre')).toMatchObject({ from: { start: '2022-03-01' }, ended: false });
		expect(linkedinRange('2008 – 2016')).toMatchObject({ from: { precision: 'year', start: '2008-01-01' }, to: { end: '2016-12-31' }, ended: true });
		expect(linkedinRange('déc. 2019 - févr. 2021')).toMatchObject({ from: { start: '2019-12-01' }, to: { start: '2021-02-01' } });
		expect(linkedinRange('')).toEqual({ from: null, to: null, ended: false });
	});
	it('all jobs from the bookmarklet, newest first', () => {
		const jobs = [
			{ r: 'Partner', c: 'PwC Switzerland', d: 'Jul 2019 - Jul 2026 · 7 yrs 1 mo' },
			{ r: 'Director', c: 'PwC Switzerland', d: 'Sep 2016 - Jul 2019' },
			{ r: 'Senior Consultant', c: 'Microsoft', d: '1998 – 2006' },
			{ r: '', c: '', d: '' }
		];
		const r = q({ name: 'Urs Muster', jobs: JSON.stringify(jobs), position: 'Partner', company: 'PwC Switzerland' })!;
		expect(r.jobs.map((j) => [j.role, j.companyName, j.from?.start, j.ended])).toEqual([
			['Partner', 'PwC Switzerland', '2019-07-01', true],
			['Director', 'PwC Switzerland', '2016-09-01', true],
			['Senior Consultant', 'Microsoft', '1998-01-01', true]
		]);
		expect(r.ended).toBe(true);
		expect(q({ name: 'X Y', jobs: 'not json' })?.jobs).toEqual([]);
	});
	it('a photo only from LinkedIn’s image CDN', () => {
		expect(q({ name: 'X Y', photo: 'https://evil.example/x.jpg' })?.photoUrl).toBe('');
		expect(q({ name: 'X Y', photo: 'http://media.licdn.com/x.jpg' })?.photoUrl).toBe('');
		expect(q({ name: 'X Y', photo: 'https://media.licdn.com.evil.example/x.jpg' })?.photoUrl).toBe('');
		expect(q({ name: 'X Y', photo: 'https://media.licdn.com:8443/x.jpg' })?.photoUrl).toBe('');
	});
	it('nothing to go on', () => {
		expect(q({})).toBeNull();
		expect(q({ text: 'hello' })).toBeNull();
	});
});
