import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import ContactForm from '#lib/components/memento/ContactForm.svelte';
import { emptyContactInput, type CompanyDTO, type ContactInput } from '#lib/memento/types.ts';

const co: CompanyDTO = { _id: 'sbb', name: 'SBB', aliases: [], website: '', industry: '', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' };
const people = [
	{ _id: 'petra', name: 'Petra Keller', photo: null },
	{ _id: 'marc', name: 'Marc Dubois', photo: null }
];

describe('ContactForm reporting lines', () => {
	it('keeps an existing line, level and dotted lines on save', async () => {
		const onsubmit = vi.fn(async () => {});
		const initial: ContactInput = {
			...emptyContactInput(),
			name: { given: 'Beat', family: 'Z', display: '' },
			employment: [{ companyId: 'sbb', role: 'Head', from: null, to: null, ended: false, reportsTo: 'petra', dottedTo: ['marc'], level: 'head' }]
		};
		render(ContactForm, { initial, companies: [co], attributes: [], contactNames: people, lang: 'en', submitLabel: 'Save', onsubmit });
		expect(screen.getByRole('button', { name: 'Remove Petra Keller' })).toBeInTheDocument();
		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsubmit).toHaveBeenCalled());
		const sent = (onsubmit.mock.calls[0] as unknown as [ContactInput])[0];
		expect(sent.employment[0]).toMatchObject({ companyId: 'sbb', reportsTo: 'petra', dottedTo: ['marc'], level: 'head', reportsToName: '' });
	});

	it('a typed manager that matches nobody goes as a new placeholder name', async () => {
		const onsubmit = vi.fn(async () => {});
		const initial: ContactInput = {
			...emptyContactInput(),
			name: { given: 'Claudia', family: 'M', display: '' },
			employment: [{ companyId: 'sbb', role: 'PO', from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }]
		};
		render(ContactForm, { initial, companies: [co], attributes: [], contactNames: people, lang: 'en', submitLabel: 'Save', onsubmit });
		const box = screen.getByLabelText('Reports to');
		await fireEvent.input(box, { target: { value: 'Group CISO' } });
		await fireEvent.keyDown(box, { key: 'Enter' });
		await tick();
		await fireEvent.click(screen.getByRole('button', { name: 'Manager' }));
		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsubmit).toHaveBeenCalled());
		const sent = (onsubmit.mock.calls[0] as unknown as [ContactInput])[0];
		expect(sent.employment[0]).toMatchObject({ reportsTo: null, reportsToName: 'Group CISO', level: 'manager' });
	});
});
