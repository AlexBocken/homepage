import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import ProjectForm from '#lib/components/memento/ProjectForm.svelte';
import { emptyProjectInput, type CompanyDTO } from '#lib/memento/types.ts';

const co = (id: string, name: string): CompanyDTO => ({ _id: id, name, aliases: [], website: '', industry: '', location: '', notes: '', tags: [], image: '', icon: '', iconDark: '' });
const companies = [co('sbb', 'SBB'), co('firm', 'Halden & Partner')];
const people = [
	{ _id: 'lena', name: 'Lena Brunner', photo: null, lastContactAt: '2026-11-01', worksAt: ['firm'] },
	{ _id: 'beat', name: 'Beat Zimmermann', photo: null, lastContactAt: '2025-01-10', worksAt: ['sbb'] }
];

describe('ProjectForm', () => {
	it('picks a client, adds people (guessing their side) and submits members', async () => {
		const onsubmit = vi.fn(async () => {});
		render(ProjectForm, { initial: emptyProjectInput(), companies, people, lang: 'en', submitLabel: 'Create', onsubmit });
		await fireEvent.input(screen.getByLabelText('Project name'), { target: { value: 'Identity' } });

		const client = screen.getByLabelText('Client');
		await fireEvent.input(client, { target: { value: 'sb' } });
		await fireEvent.keyDown(client, { key: 'Enter' });
		await tick();
		expect(screen.getByRole('button', { name: 'Remove SBB' })).toBeInTheDocument();

		// Status: a segmented control.
		await fireEvent.click(screen.getByRole('button', { name: 'Done' }));

		// People: Beat works at the client → client side; Lena → my team.
		const add = screen.getByLabelText('People on the project');
		for (const name of ['beat', 'lena']) {
			await fireEvent.input(add, { target: { value: name } });
			await fireEvent.keyDown(add, { key: 'Enter' });
			await tick();
		}
		await fireEvent.input(screen.getByLabelText('Role on the project Lena Brunner'), { target: { value: 'Architect' } });
		const lenaSide = screen.getByRole('group', { name: 'Side Lena Brunner' });
		await fireEvent.click(lenaSide.querySelectorAll('button')[2]); // partner

		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsubmit).toHaveBeenCalled());
		const [input, members] = onsubmit.mock.calls[0] as unknown as [Record<string, unknown>, unknown[]];
		expect(input).toMatchObject({ name: 'Identity', clientId: 'sbb', clientName: '', status: 'done' });
		expect(members).toEqual([
			{ contactId: 'beat', role: '', side: 'client' },
			{ contactId: 'lena', role: 'Architect', side: 'partner' }
		]);
	});

	it('without people, leaves members alone; a new client goes by name', async () => {
		const onsubmit = vi.fn(async () => {});
		render(ProjectForm, { initial: emptyProjectInput(), companies, lang: 'en', submitLabel: 'Create', onsubmit });
		expect(screen.queryByLabelText('People on the project')).toBeNull();
		await fireEvent.input(screen.getByLabelText('Project name'), { target: { value: 'X' } });
		const client = screen.getByLabelText('Client');
		await fireEvent.input(client, { target: { value: 'Swiss Re' } });
		await fireEvent.keyDown(client, { key: 'Enter' });
		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsubmit).toHaveBeenCalled());
		const [input, members] = onsubmit.mock.calls[0] as unknown as [Record<string, unknown>, unknown];
		expect(input).toMatchObject({ clientId: null, clientName: 'Swiss Re' });
		expect(members).toBeNull();
	});
});
