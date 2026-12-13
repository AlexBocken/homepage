import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import EventEditor from '#lib/components/memento/EventEditor.svelte';
import type { CompanyDTO, ProjectDTO } from '#lib/memento/types.ts';

const co = (id: string, name: string, icon = ''): CompanyDTO => ({ _id: id, name, aliases: [], website: '', industry: '', location: '', notes: '', tags: [], image: '', icon, iconDark: '' });
const companies = [co('sbb', 'SBB', 'logo.webp'), co('ubs', 'UBS')];
const projects: ProjectDTO[] = [
	{ _id: 'p1', name: 'Identity Programme', aliases: [], clientId: 'sbb', topics: [], period: null, status: 'active', location: '', notes: '', me: { involved: true, role: '' } }
];
const people = [
	{ _id: 'lena', name: 'Lena Brunner', photo: 'lena.webp', lastContactAt: '2026-11-01' },
	{ _id: 'beat', name: 'Beat Zimmermann', photo: null, lastContactAt: '2025-01-10' }
];

describe('EventEditor', () => {
	let fetchMock: ReturnType<typeof vi.fn>;
	beforeEach(() => {
		fetchMock = vi.fn(async (_url: string, init: RequestInit) => new Response(JSON.stringify({ _id: 'e1', ...JSON.parse(String(init.body)) }), { status: 201 }));
		vi.stubGlobal('fetch', fetchMock);
	});
	afterEach(() => vi.unstubAllGlobals());

	it('picks people with faces, a project (filling its client) and posts ids', async () => {
		const onsaved = vi.fn();
		render(EventEditor, { contactNames: people, companies, projects, lang: 'en', onsaved, oncancel: () => {} });
		await fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Kick-off' } });

		// People: suggestions show faces (photo or initials), most recent first.
		const pills = () => Array.from(document.querySelectorAll('#event-people-pills .pill')).map((p) => p.textContent?.trim());
		expect(pills()[0]).toBe('Lena Brunner');
		expect(pills()[1]).toMatch(/^BZ\s*Beat Zimmermann$/);
		expect(document.querySelector('#event-people-pills img')?.getAttribute('src')).toContain('lena.webp');
		await fireEvent.input(screen.getByLabelText('People'), { target: { value: 'bea' } });
		await fireEvent.keyDown(screen.getByLabelText('People'), { key: 'Enter' });
		await tick();
		expect(screen.getByRole('button', { name: 'Remove Beat Zimmermann' })).toBeInTheDocument();

		// Project: picking it fills the company with its client.
		const project = screen.getByLabelText('Project');
		await fireEvent.focus(project);
		await fireEvent.click(screen.getByRole('button', { name: /Identity Programme/ }));
		await tick();
		expect(screen.getByRole('button', { name: 'Remove SBB' })).toBeInTheDocument();

		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsaved).toHaveBeenCalled());
		const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
		expect(body).toMatchObject({ title: 'Kick-off', contactIds: ['beat'], projectId: 'p1', companyId: 'sbb', companyName: '' });
	});

	it('a typed company that matches nothing becomes a new one', async () => {
		const onsaved = vi.fn();
		render(EventEditor, { contactNames: people, companies, projects, defaultContactIds: ['lena'], lang: 'en', onsaved, oncancel: () => {} });
		await fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Lunch' } });
		const company = screen.getByLabelText('Company / client');
		await fireEvent.input(company, { target: { value: 'Swiss Re' } });
		await fireEvent.keyDown(company, { key: 'Enter' });
		await tick();
		expect(screen.getByText('new')).toBeInTheDocument();
		await fireEvent.submit(document.querySelector('form')!);
		await waitFor(() => expect(onsaved).toHaveBeenCalled());
		const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
		expect(body).toMatchObject({ companyId: null, companyName: 'Swiss Re', projectId: null, contactIds: ['lena'] });
	});
});
