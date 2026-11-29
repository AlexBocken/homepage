import { describe, expect, it } from 'vitest';
import { contactsToVCards, parseVCards } from './vcard';
import { emptyContactInput, type CompanyDTO, type ContactDTO } from './types';

const co: CompanyDTO = { _id: 'sbb', name: 'SBB', aliases: [], website: '', industry: '', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' };
const contact = {
	...emptyContactInput(),
	_id: 'beat',
	name: { given: 'Beat', family: 'Zimmermann', display: '' },
	aliases: ['Bea'],
	photos: [],
	projects: [],
	employment: [{ companyId: 'sbb', role: 'Head of IAM; Security', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }],
	channels: [
		{ kind: 'email', value: 'beat@example.com', label: 'work' },
		{ kind: 'phone', value: '+41 79 000 00 00', label: '' }
	],
	linkedinUrl: 'https://www.linkedin.com/in/beat-z',
	dates: [{ kind: 'birthday', label: '', month: 3, day: 7, year: null }],
	tags: ['iam', 'decision-maker'],
	notes: 'Hates surprises.\nPre-wire everything, really everything, before any steering committee meeting.',
	lastContactAt: null,
	createdAt: '',
	updatedAt: ''
} as ContactDTO;

describe('vCard', () => {
	it('writes 3.0 with escaping and folding', () => {
		const v = contactsToVCards([contact], [co]);
		expect(v).toContain('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Zimmermann;Beat;;;\r\nFN:Beat Zimmermann');
		expect(v).toContain('ORG:SBB\r\nTITLE:Head of IAM\\; Security');
		expect(v).toContain('EMAIL;TYPE=INTERNET;TYPE=WORK:beat@example.com');
		expect(v).toContain('BDAY:--0307');
		expect(v).toContain('URL;TYPE=LinkedIn:https://www.linkedin.com/in/beat-z');
		for (const line of v.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
	});

	it('round-trips through import', () => {
		const [card] = parseVCards(contactsToVCards([contact], [co]), emptyContactInput);
		expect(card.name).toBe('Beat Zimmermann');
		expect(card.input.employment[0]).toMatchObject({ companyName: 'SBB', role: 'Head of IAM; Security' });
		expect(card.input.linkedinUrl).toBe('https://www.linkedin.com/in/beat-z');
		expect(card.input.channels.map((c) => [c.kind, c.value])).toEqual([
			['email', 'beat@example.com'],
			['phone', '+41 79 000 00 00']
		]);
		expect(card.input.dates).toEqual([{ kind: 'birthday', label: '', month: 3, day: 7, year: null }]);
		expect(card.input.tags).toEqual(['iam', 'decision-maker']);
		expect(card.input.notes).toBe(contact.notes);
		expect(card.input.aliases).toEqual(['Bea']);
	});

	it('reads what phones and Outlook export (2.1, quoted-printable, groups, 4.0)', () => {
		const text = [
			'BEGIN:VCARD',
			'VERSION:2.1',
			'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=BCrg;;;',
			'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=BCrg M=C3=BCller',
			'TEL;CELL:+41790000001',
			'NOTE;ENCODING=QUOTED-PRINTABLE:Line one=0D=0ALine =',
			'two',
			'END:VCARD',
			'BEGIN:VCARD',
			'VERSION:4.0',
			'FN:Anna Roth',
			'item1.EMAIL;TYPE=work:anna@example.com',
			'BDAY:19790514',
			'ORG:ETH Zürich;Informatik',
			'END:VCARD'
		].join('\r\n');
		const [a, b] = parseVCards(text, emptyContactInput);
		expect(a.input.name).toMatchObject({ given: 'Jürg', family: 'Müller' });
		expect(a.input.channels).toEqual([{ kind: 'phone', value: '+41790000001', label: 'cell' }]);
		expect(a.input.notes).toBe('Line one\nLine two');
		expect(b.input.name).toMatchObject({ given: 'Anna', family: 'Roth' });
		expect(b.emails).toEqual(['anna@example.com']);
		expect(b.input.dates[0]).toMatchObject({ month: 5, day: 14, year: 1979 });
		expect(b.input.employment[0].companyName).toBe('ETH Zürich');
	});
});
