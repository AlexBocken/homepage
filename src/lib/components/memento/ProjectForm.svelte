<script lang="ts" module>
	/** Someone on the project, as the form edits it. */
	export interface MemberInput {
		contactId: string;
		role: string;
		side: 'firm' | 'client' | 'partner';
	}
	/** A person the form can add: name, face, current employers (to guess their side). */
	export interface PersonLite {
		_id: string;
		name: string;
		photo?: string | null;
		lastContactAt?: string | null;
		archived?: boolean;
		worksAt?: string[];
	}
</script>

<script lang="ts">
	import Toggle from '$lib/components/Toggle.svelte';
	import Avatar from './Avatar.svelte';
	import EntityPicker, { type PickItem } from './EntityPicker.svelte';
	import FuzzyDateInput from './FuzzyDateInput.svelte';
	import TopicInput from './TopicInput.svelte';
	import { m, enumLabel, type MementoLang } from '$lib/js/mementoI18n';
	import { PROJECT_SIDES, PROJECT_STATUSES, type CompanyDTO, type ProjectInput } from '$lib/memento/types';

	let {
		initial,
		companies,
		topics = [],
		topicCounts = {},
		people,
		initialMembers = [],
		lang,
		submitLabel,
		onsubmit,
		oncancel
	}: {
		initial: ProjectInput;
		companies: CompanyDTO[];
		/** Topics already used on other projects, for autocomplete. */
		topics?: string[];
		topicCounts?: Record<string, number>;
		/** People who can be put on the project; omit to leave members alone. */
		people?: PersonLite[];
		initialMembers?: MemberInput[];
		lang: MementoLang;
		submitLabel: string;
		/** `members` is null when the form doesn't manage them. */
		onsubmit: (input: ProjectInput, members: MemberInput[] | null) => Promise<void>;
		oncancel?: () => void;
	} = $props();

	const t = $derived(m[lang]);

	// svelte-ignore state_referenced_locally
	const src = $state.snapshot(initial) as ProjectInput;
	let f = $state(src);
	let clientIds = $state<string[]>(src.clientId ? [src.clientId] : []);
	let clientName = $state(src.clientId ? '' : (src.clientName ?? ''));
	let aliases = $state(src.aliases.join(', '));
	// svelte-ignore state_referenced_locally
	let members = $state<MemberInput[]>(initialMembers.map((x) => ({ ...x })));
	let saving = $state(false);
	let errorMsg = $state('');

	const companyItems = $derived<PickItem[]>(
		[...companies].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ id: c._id, label: c.name, sub: c.industry || undefined, company: c }))
	);
	const personById = $derived(new Map((people ?? []).map((p) => [p._id, p])));
	const personItems = $derived<PickItem[]>(
		[...(people ?? [])]
			.sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || (b.lastContactAt ?? '').localeCompare(a.lastContactAt ?? '') || a.name.localeCompare(b.name))
			.map((p) => ({ id: p._id, label: p.name, photo: p.photo ?? null }))
	);
	const memberIds = $derived(members.map((x) => x.contactId));

	/** New people join on the client side if they work at the client now, else on mine. */
	function membersPicked(ids: string[]) {
		for (const id of ids) {
			if (members.some((x) => x.contactId === id)) continue;
			const atClient = !!clientIds[0] && !!personById.get(id)?.worksAt?.includes(clientIds[0]);
			members.push({ contactId: id, role: '', side: atClient ? 'client' : 'firm' });
		}
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		errorMsg = '';
		saving = true;
		const input: ProjectInput = {
			...$state.snapshot(f),
			aliases: aliases
				.split(',')
				.map((x) => x.trim())
				.filter(Boolean),
			clientId: clientIds[0] ?? null,
			clientName: clientIds.length ? '' : clientName.trim()
		};
		try {
			await onsubmit(input, people ? $state.snapshot(members) : null);
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}
</script>

<form class="project-form" onsubmit={submit}>
	<div class="m-grid">
		<label class="m-field"><span>{t.project_name}</span><input id="project-name" bind:value={f.name} required autocomplete="off" /></label>
		<EntityPicker
			id="project-client"
			items={companyItems}
			bind:value={clientIds}
			bind:newName={clientName}
			allowNew
			label={t.client}
			placeholder={t.picker_company}
			removeLabel={t.remove}
			newLabel={t.picker_new}
			suggestLabel={t.q_suggestions}
		/>
	</div>

	<fieldset class="segmented-field">
		<legend>{t.project_status}</legend>
		<div class="segmented">
			{#each PROJECT_STATUSES as s (s)}
				<button type="button" aria-pressed={f.status === s} onclick={() => (f.status = f.status === s ? '' : s)}>{enumLabel(t, 'ps_', s)}</button>
			{/each}
		</div>
	</fieldset>

	<TopicInput
		id="project-topics"
		bind:value={f.topics}
		suggestions={topics}
		counts={topicCounts}
		label={t.topics}
		placeholder={t.topics_hint}
		removeLabel={t.remove}
		moreLabel={t.more_tags}
		suggestLabel={t.q_suggestions}
	/>
	<div class="m-grid">
		<FuzzyDateInput bind:value={f.period} {lang} label={t.period} />
		<label class="m-field"><span>{t.location}</span><input bind:value={f.location} /></label>
		<label class="m-field"><span>{t.aliases}</span><input bind:value={aliases} placeholder={t.comma_hint} /></label>
	</div>

	{#if people}
		<section class="members">
			<EntityPicker
				id="project-members"
				items={personItems}
				value={memberIds}
				multiple
				showChosen={false}
				onchange={membersPicked}
				label={t.project_members}
				placeholder={t.picker_people}
				removeLabel={t.remove}
				suggestLabel={t.q_suggestions}
				max={6}
			/>
			{#if members.length}
				<ul class="rows">
					{#each members as row, i (row.contactId)}
						{@const p = personById.get(row.contactId)}
						<li>
							<span class="who"><Avatar file={p?.photo ?? null} name={p?.name ?? '?'} size={28} /><span>{p?.name ?? '?'}</span></span>
							<input class="member-role" bind:value={row.role} placeholder={t.project_role} aria-label="{t.project_role} {p?.name ?? ''}" />
							<span class="segmented small" role="group" aria-label="{t.side} {p?.name ?? ''}">
								{#each PROJECT_SIDES as sd (sd)}
									<button type="button" aria-pressed={row.side === sd} onclick={() => (row.side = sd)}>{enumLabel(t, 'side_', sd)}</button>
								{/each}
							</span>
							<button type="button" class="m-btn icon danger" aria-label="{t.remove} {p?.name ?? ''}" onclick={() => members.splice(i, 1)}>×</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	<div class="me">
		<Toggle bind:checked={f.me.involved} label={t.me_involved} />
		{#if f.me.involved}
			<label class="m-field"><span>{t.my_role}</span><input id="project-my-role" bind:value={f.me.role} /></label>
		{/if}
	</div>
	<label class="m-field"><span>{t.notes}</span><textarea bind:value={f.notes} rows="4"></textarea></label>

	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
	<div class="actions">
		{#if oncancel}<button type="button" class="m-btn" onclick={oncancel}>{t.cancel}</button>{/if}
		<button type="submit" class="m-btn primary" disabled={saving}>{saving ? t.saving : submitLabel}</button>
	</div>
</form>

<style>
	.project-form {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
	}
	.segmented-field {
		border: none;
		margin: 0;
		padding: 0;
	}
	.segmented-field legend {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		font-weight: 500;
		padding: 0;
		margin-bottom: 0.25rem;
	}
	/* One choice of a few: a segmented control instead of a select. */
	.segmented {
		display: inline-flex;
		flex-wrap: wrap;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-md);
		padding: 2px;
		gap: 2px;
	}
	.segmented button {
		border: none;
		background: none;
		color: var(--color-text-secondary);
		border-radius: calc(var(--radius-md) - 2px);
		padding: 0.35rem 0.8rem;
		font: inherit;
		font-size: 0.88rem;
		cursor: pointer;
	}
	.segmented button:hover {
		color: var(--color-text-primary);
	}
	.segmented button[aria-pressed='true'] {
		background: var(--color-surface);
		color: var(--color-text-primary);
		box-shadow: var(--shadow-sm);
	}
	.segmented.small button {
		padding: 0.2rem 0.55rem;
		font-size: 0.8rem;
	}
	.members {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		padding: 0.9rem 0;
		border-top: 1px solid var(--color-border);
		border-bottom: 1px solid var(--color-border);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.rows li {
		display: grid;
		grid-template-columns: minmax(10rem, 1.2fr) minmax(8rem, 1fr) auto auto;
		gap: 0.6rem;
		align-items: center;
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.rows li:last-child {
		border-bottom: none;
	}
	@media (max-width: 640px) {
		.rows li {
			grid-template-columns: 1fr auto;
		}
		.rows .member-role {
			grid-column: 1 / -1;
			grid-row: 2;
		}
		.rows .segmented {
			grid-column: 1 / -1;
			grid-row: 3;
		}
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.who span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.me {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.5rem;
		align-items: flex-end;
	}
	.me .m-field {
		flex: 1 1 14rem;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
