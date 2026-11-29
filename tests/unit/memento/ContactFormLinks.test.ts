import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import ContactForm from '$lib/components/memento/ContactForm.svelte';
import { emptyContactInput, type ContactInput } from '$lib/memento/types';

const people = [
	{ _id: 'ben', name: 'Ben Huber', photo: null },
	{ _id: 'sophie', name: 'Sophie Lambert', photo: null }
];

describe('ContactForm connections and introducer', () => {
	it('adds a connection with a kind and note, and picks who introduced us', async () => {
		const onsubmit = vi.fn(async () => {});
		const initial: ContactInput = { ...emptyContactInput(), name: { given: 'Anna', family: 'H', display: '' } };
		render(ContactForm, { initial, companies: [], attributes: [], contactNames: people, lang: 'en', submitLabel: 'Save', onsubmit });

		const intro = screen.getByLabelText('Introduced by');
		await fireEvent.input(intro, { target: { value: 'soph' } });
		await fireEvent.keyDown(intro, { key: 'Enter' });
		await tick();

		const add = screen.getByLabelText('Connect a person');
		await fireEvent.input(add, { target: { value: 'ben' } });
		await fireEvent.keyDown(add, { key: 'Enter' });
		await tick();
		await fireEvent.click(screen.getByRole('group', { name: 'Kind Ben Huber' }).querySelectorAll('button')[1]); // partner
		await fireEvent.input(screen.getByLabelText('Note (e.g. "husband") Ben Huber'), { target: { value: 'husband' } });

		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsubmit).toHaveBeenCalled());
		const sent = (onsubmit.mock.calls[0] as unknown as [ContactInput])[0];
		expect(sent.met.introducedBy).toBe('sophie');
		expect(sent.links).toEqual([{ contactId: 'ben', kind: 'partner', note: 'husband' }]);
	});
});
