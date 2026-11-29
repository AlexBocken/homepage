import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import TopicInput from '$lib/components/memento/TopicInput.svelte';
import CompanyMark from '$lib/components/memento/CompanyMark.svelte';

const props = {
	id: 'tags',
	label: 'Tags',
	removeLabel: 'Remove',
	moreLabel: 'more',
	suggestions: Array.from({ length: 15 }, (_, i) => `tag${String(i).padStart(2, '0')}`).concat(['investor']),
	counts: { tag00: 9, investor: 2 }
};
const pills = () => Array.from(document.querySelectorAll('.pill')).map((p) => p.textContent?.trim());

describe('TopicInput', () => {
	it('lists tags in use as pills, most used first, with a "more" toggle', async () => {
		render(TopicInput, props);
		expect(pills()).toHaveLength(12);
		expect(pills()[0]).toBe('tag009');
		await fireEvent.click(screen.getByRole('button', { name: '+ 4 more' }));
		expect(pills()).toHaveLength(16);
	});

	it('narrows as you type and adds a pill on click', async () => {
		render(TopicInput, props);
		const input = screen.getByLabelText('Tags') as HTMLInputElement;
		await fireEvent.input(input, { target: { value: 'inv' } });
		expect(pills()).toEqual(['investor2']);
		await fireEvent.click(screen.getByRole('button', { name: /investor/ }));
		await tick();
		expect(screen.getByRole('button', { name: 'Remove investor' })).toBeInTheDocument();
		expect(input.value).toBe('');
		expect(pills()).not.toContain('investor2');
	});

	it('Enter and comma add what is typed; leaving the field keeps it', async () => {
		render(TopicInput, props);
		const input = screen.getByLabelText('Tags') as HTMLInputElement;
		await fireEvent.input(input, { target: { value: 'New Thing' } });
		await fireEvent.keyDown(input, { key: 'Enter' });
		expect(screen.getByRole('button', { name: 'Remove new-thing' })).toBeInTheDocument();
		await fireEvent.input(input, { target: { value: 'a, b' } });
		await fireEvent.focusOut(input, { relatedTarget: document.body });
		expect(screen.getByRole('button', { name: 'Remove a' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Remove b' })).toBeInTheDocument();
	});
});

describe('CompanyMark', () => {
	it('shows the light logo by default, falls back to the dark one, and renders nothing without', () => {
		const { container, unmount } = render(CompanyMark, { company: { icon: 'a.webp', iconDark: 'b.webp' } });
		expect(container.querySelector('img')?.getAttribute('src')).toContain('a.webp');
		unmount();
		const r2 = render(CompanyMark, { company: { icon: '', iconDark: 'b.webp' } });
		expect(r2.container.querySelector('img')?.getAttribute('src')).toContain('b.webp');
		r2.unmount();
		const r3 = render(CompanyMark, { company: { icon: '', iconDark: '' } });
		expect(r3.container.querySelector('img')).toBeNull();
	});
});
