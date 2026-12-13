<script lang="ts">
	import FuzzyDateInput from './FuzzyDateInput.svelte';
	import EntityPicker, { type PickItem } from './EntityPicker.svelte';
	import TopicInput from './TopicInput.svelte';
	import { api } from '#lib/memento/api.ts';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { EVENT_TYPES, type CompanyDTO, type EventDTO, type EventType, type ProjectDTO } from '#lib/memento/types.ts';
	import { todayIso, type FuzzyDate } from '#lib/memento/fuzzyDate.ts';

	let {
		event = null,
		contactNames,
		companies,
		projects = [],
		defaultContactIds = [],
		defaultProjectId = null,
		tagSuggestions = [],
		tagCounts = {},
		lang,
		onsaved,
		oncancel
	}: {
		event?: EventDTO | null;
		/** People to pick from; with a photo and last contact when known (faces, order). */
		contactNames: { _id: string; name: string; photo?: string | null; lastContactAt?: string | null; archived?: boolean }[];
		companies: CompanyDTO[];
		projects?: ProjectDTO[];
		defaultContactIds?: string[];
		defaultProjectId?: string | null;
		/** Event tags in use, most used first, with counts — for the tag pills. */
		tagSuggestions?: string[];
		tagCounts?: Record<string, number>;
		lang: MementoLang;
		/** Called with the saved event. */
		onsaved: (event: EventDTO) => void | Promise<void>;
		oncancel: () => void;
	} = $props();

	const t = $derived(m[lang]);

	// svelte-ignore state_referenced_locally
	const src = event;
	let title = $state(src?.title ?? '');
	let type = $state<EventType>(src?.type ?? 'meeting');
	let date = $state<FuzzyDate | null>(src ? src.date : { precision: 'day', start: todayIso(), end: todayIso() });
	let location = $state(src?.location ?? '');
	let description = $state(src?.description ?? '');
	// svelte-ignore state_referenced_locally
	const startProject = src ? src.projectId : defaultProjectId;
	// svelte-ignore state_referenced_locally
	const startCompany = src?.companyId ?? (startProject ? (projects.find((p) => p._id === startProject)?.clientId ?? null) : null);
	let companyIds = $state<string[]>(startCompany ? [startCompany] : []);
	let companyName = $state('');
	let projectIds = $state<string[]>(startProject ? [startProject] : []);
	let tags = $state<string[]>([...(src?.tags ?? [])]);
	// svelte-ignore state_referenced_locally
	let people = $state<string[]>(src ? [...src.contactIds] : [...defaultContactIds]);
	let saving = $state(false);
	let errorMsg = $state('');

	const companyById = $derived(new Map(companies.map((c) => [c._id, c])));
	// People: most recently seen first, archived last — who you're likely logging.
	const personItems = $derived<PickItem[]>(
		[...contactNames]
			.sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || (b.lastContactAt ?? '').localeCompare(a.lastContactAt ?? '') || a.name.localeCompare(b.name))
			.map((c) => ({ id: c._id, label: c.name, photo: c.photo ?? null }))
	);
	const companyItems = $derived<PickItem[]>(
		[...companies].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ id: c._id, label: c.name, sub: c.industry || undefined, company: c }))
	);
	const projectItems = $derived<PickItem[]>(
		projects.map((p) => {
			const client = p.clientId ? companyById.get(p.clientId) : null;
			return { id: p._id, label: p.name, sub: client?.name, company: client ?? null };
		})
	);
	// Picking a project fills in its client as the company, if none is set yet.
	function projectPicked(ids: string[]) {
		const client = ids[0] ? projects.find((p) => p._id === ids[0])?.clientId : null;
		if (client && !companyIds.length && !companyName) companyIds = [client];
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		errorMsg = '';
		const body = {
			title,
			type,
			date,
			location,
			description,
			companyId: companyIds[0] ?? null,
			companyName: companyIds.length ? '' : companyName,
			projectId: projectIds[0] ?? null,
			contactIds: people,
			tags
		};
		try {
			const saved = src ? await api<EventDTO>(`/events/${src._id}`, 'PUT', body) : await api<EventDTO>('/events', 'POST', body);
			await onsaved(saved);
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}
</script>

<form class="m-card event-editor" onsubmit={save}>
	<h2>{src ? t.edit_event : t.add_event}</h2>
	<div class="m-grid">
		<label class="m-field"><span>{t.event_title}</span><input id="event-title" bind:value={title} required /></label>
		<label class="m-field">
			<span>{t.event_type}</span>
			<select id="event-type" bind:value={type}>
				{#each EVENT_TYPES as ty (ty)}<option value={ty}>{enumLabel(t, 'ev_', ty)}</option>{/each}
			</select>
		</label>
		<FuzzyDateInput bind:value={date} {lang} label={t.met_date} />
		<label class="m-field"><span>{t.location}</span><input id="event-location" bind:value={location} /></label>
	</div>

	<div class="pickers">
		<EntityPicker
			id="event-people"
			items={personItems}
			bind:value={people}
			multiple
			label={t.participants}
			placeholder={t.picker_people}
			removeLabel={t.remove}
			suggestLabel={t.q_suggestions}
		/>
		<div class="m-grid">
			<EntityPicker
				id="event-company"
				items={companyItems}
				bind:value={companyIds}
				bind:newName={companyName}
				allowNew
				label={t.event_company}
				placeholder={t.picker_company}
				removeLabel={t.remove}
				newLabel={t.picker_new}
				suggestLabel={t.q_suggestions}
			/>
			{#if projects.length}
				<EntityPicker
					id="event-project"
					items={projectItems}
					bind:value={projectIds}
					onchange={projectPicked}
					label={t.project}
					placeholder={t.picker_project}
					removeLabel={t.remove}
					suggestLabel={t.q_suggestions}
				/>
			{/if}
		</div>
		<TopicInput
			id="event-tags"
			bind:value={tags}
			suggestions={tagSuggestions}
			counts={tagCounts}
			label={t.tags}
			placeholder={t.comma_hint}
			removeLabel={t.remove}
			moreLabel={t.more_tags}
			suggestLabel={t.q_suggestions}
		/>
	</div>

	<label class="m-field gap-top">
		<span>{t.description}</span>
		<textarea id="event-description" bind:value={description} rows="4"></textarea>
	</label>

	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
	<div class="actions">
		<button type="button" class="m-btn" onclick={oncancel}>{t.cancel}</button>
		<button type="submit" class="m-btn primary" disabled={saving || !people.length}>{saving ? t.saving : t.save}</button>
	</div>
</form>

<style>
	.event-editor {
		margin-bottom: 1rem;
	}
	.gap-top {
		margin-top: 0.75rem;
	}
	.pickers {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		margin-top: 0.9rem;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
