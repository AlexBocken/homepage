import { describe, expect, it } from 'vitest';
import { linkedinFromText, nameFromSlug, parseQuickAdd, splitHeadline } from './quickadd';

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
			companyName: ''
		});
		expect(q({ title: '(3) Beat Zimmermann | LinkedIn', url: 'https://www.linkedin.com/in/bzimmermann' })).toMatchObject({ given: 'Beat', family: 'Zimmermann' });
	});
	it('the bookmarklet', () => {
		expect(q({ linkedin: 'https://www.linkedin.com/in/x-y-77', name: 'Anna Maria Roth', role: 'Professor at ETH Zürich' })).toEqual({
			linkedinUrl: 'https://www.linkedin.com/in/x-y-77',
			given: 'Anna Maria',
			family: 'Roth',
			role: 'Professor',
			companyName: 'ETH Zürich'
		});
	});
	it('nothing to go on', () => {
		expect(q({})).toBeNull();
		expect(q({ text: 'hello' })).toBeNull();
	});
});
