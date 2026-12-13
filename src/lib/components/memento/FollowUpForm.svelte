<script lang="ts">
	import DatePicker from '#lib/components/DatePicker.svelte';
	import EntityPicker, { type PickItem } from './EntityPicker.svelte';
	import { m, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import type { FollowUpDTO } from '#lib/memento/types.ts';

	/** Add or edit a follow-up: what, about whom, by when (optional). */
	let {
		followUp = null,
		people,
		defaultContactIds = [],
		eventId = null,
		lang,
		onsaved,
		oncancel
	}: {
		followUp?: FollowUpDTO | null;
		people: { _id: string; name: string; photo?: string | null; archived?: boolean }[];
		defaultContactIds?: string[];
		eventId?: string | null;
		lang: MementoLang;
		onsaved: (f: FollowUpDTO) => void | Promise<void>;
		oncancel: () => void;
	} = $props();

	const t = $derived(m[lang]);
	// svelte-ignore state_referenced_locally
	const src = followUp;
	let title = $state(src?.title ?? '');
	let due = $state(src?.due ?? '');
	// svelte-ignore state_referenced_locally
	let contactIds = $state<string[]>(src ? [...src.contactIds] : [...defaultContactIds]);
	let saving = $state(false);
	let errorMsg = $state('');

	const items = $derived<PickItem[]>(people.filter((p) => !p.archived).map((p) => ({ id: p._id, label: p.name, photo: p.photo ?? null })));

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		errorMsg = '';
		const body = { title, due: due || null, contactIds, eventId: src ? src.eventId : eventId };
		try {
			const saved = src ? await api<FollowUpDTO>(`/followups/${src._id}`, 'PUT', body) : await api<FollowUpDTO>('/followups', 'POST', body);
			await onsaved(saved);
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}
</script>

<form class="m-card followup-form" onsubmit={save}>
	<div class="row">
		<label class="m-field what"><span>{t.followup_what}</span><input id="followup-title" bind:value={title} required placeholder={t.followup_placeholder} /></label>
		<div class="m-field when">
			<span>{t.followup_due}</span>
			<span class="date"><DatePicker bind:value={due} {lang} />{#if due}<button type="button" class="m-btn icon" aria-label={t.remove} onclick={() => (due = '')}>×</button>{/if}</span>
		</div>
	</div>
	<EntityPicker
		id="followup-people"
		{items}
		bind:value={contactIds}
		multiple
		label={t.followup_about}
		placeholder={t.picker_people}
		removeLabel={t.remove}
		suggestLabel={t.q_suggestions}
		max={5}
	/>
	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
	<div class="actions">
		<button type="button" class="m-btn" onclick={oncancel}>{t.cancel}</button>
		<button type="submit" class="m-btn primary" disabled={saving || !contactIds.length}>{saving ? t.saving : t.save}</button>
	</div>
</form>

<style>
	.followup-form {
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
		margin-bottom: 1rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		align-items: flex-end;
	}
	.what {
		flex: 1 1 16rem;
	}
	.when {
		flex: 0 0 auto;
	}
	.date {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
