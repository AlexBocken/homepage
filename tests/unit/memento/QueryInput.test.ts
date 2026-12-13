import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import QueryInput from '#lib/components/memento/QueryInput.svelte';
import type { Vocab } from '#lib/memento/query.ts';
import { CONTACT_SCHEMA as schema } from '#lib/memento/schemas.ts';

const vocab: Vocab = {
	lists: {
		names: ['Lena Brunner'],
		companies: ['SBB', 'Zurich Insurance'],
		clients: ['SBB', 'Zurich Insurance'],
		projects: ['Identity Programme'],
		tags: ['iam', 'investor'],
		topics: ['iam', 'pam']
	},
	custom: [{ slug: 'dietary', label: 'Dietary', options: ['vegan'] }]
};

async function type(input: HTMLInputElement, value: string) {
	input.focus();
	await fireEvent.focus(input);
	input.value = value;
	input.setSelectionRange(value.length, value.length);
	await fireEvent.input(input, { target: { value } });
	await tick();
}

const options = () => screen.queryAllByRole('option').map((o) => o.textContent?.trim());

describe('QueryInput', () => {
	it('suggests a field, then its values, completing with Tab and quoting', async () => {
		render(QueryInput, { vocab, schema, lang: 'en' });
		const input = screen.getByRole('combobox') as HTMLInputElement;

		await type(input, 'cli');
		expect(options()[0]).toContain('client:');
		await fireEvent.keyDown(input, { key: 'Tab' });
		await tick();
		expect(input.value).toBe('client:');
		// Still open: the field now wants a value.
		expect(options()).toEqual(expect.arrayContaining([expect.stringContaining('Zurich Insurance')]));

		await type(input, 'client:zu');
		await fireEvent.keyDown(input, { key: 'Enter' });
		await tick();
		expect(input.value).toBe('client:"Zurich Insurance" ');
	});

	it('arrow keys move the selection and Escape closes', async () => {
		render(QueryInput, { vocab, schema, lang: 'en' });
		const input = screen.getByRole('combobox') as HTMLInputElement;
		await type(input, '#i');
		expect(options()).toEqual(['#iam', '#investor']);
		await fireEvent.keyDown(input, { key: 'ArrowDown' });
		await tick();
		expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
		await fireEvent.keyDown(input, { key: 'Escape' });
		await tick();
		expect(options()).toEqual([]);
	});

	it('highlights fields, tags and exclusions', async () => {
		render(QueryInput, { vocab, schema, lang: 'en', value: 'client:sbb -#iam OR x' });
		const mirror = document.querySelector('.mirror')!;
		expect(mirror.querySelector('.fname')?.textContent).toBe('client');
		expect(mirror.querySelector('.neg')?.textContent).toBe('-');
		expect(mirror.querySelector('.tag')?.getAttribute('style')).toMatch(/--tag-h: \d+/);
		expect(mirror.querySelector('.kw')?.textContent).toBe('OR');
	});

	it('help lists fields and inserts an example', async () => {
		render(QueryInput, { vocab, schema, lang: 'en' });
		await fireEvent.click(screen.getByRole('button', { name: 'Search syntax' }));
		expect(screen.getByText('Client of a project')).toBeInTheDocument();
		expect(screen.getByText('dietary')).toBeInTheDocument();
		await fireEvent.click(screen.getByText('close>=4'));
		expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('close>=4');
	});

	it('shows parse warnings', () => {
		render(QueryInput, { vocab, schema, lang: 'en', warnings: [{ kind: 'unknown_field', text: 'colour' }] });
		expect(screen.getByRole('status').textContent).toContain('colour');
	});
});
