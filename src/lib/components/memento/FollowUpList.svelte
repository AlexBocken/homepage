<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from './Avatar.svelte';
	import FollowUpForm from './FollowUpForm.svelte';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import Check from '@lucide/svelte/icons/check';
	import { confirm } from '#lib/js/confirmDialog.svelte.ts';
	import { m, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { formatFuzzy, todayIso } from '#lib/memento/fuzzyDate.ts';
	import type { FollowUpDTO } from '#lib/memento/types.ts';

	/**
	 * Follow-ups with a round tick box. Ticking one off offers to log it as an
	 * event right there ("done, and it happened"). Grouped by overdue /
	 * upcoming / no date where that helps; done ones fold away.
	 */
	let {
		items,
		people,
		lang,
		grouped = false,
		showPeople = true
	}: {
		items: FollowUpDTO[];
		people: { _id: string; name: string; photo?: string | null; archived?: boolean }[];
		lang: MementoLang;
		grouped?: boolean;
		showPeople?: boolean;
	} = $props();

	const t = $derived(m[lang]);
	const fill = (s: string, n: number) => s.replace('{n}', String(n));
	const today = todayIso();
	let showDone = $state(false);
	let editing = $state<string | null>(null);
	/** Just ticked off: offer to log it as an event. */
	let justDone = $state<string | null>(null);
	const personById = $derived(new Map(people.map((p) => [p._id, p])));

	// A just-ticked item stays where it was (struck through) until its
	// "log it as an event?" prompt is answered.
	const open = $derived(items.filter((f) => !f.done || f._id === justDone));
	const done = $derived(items.filter((f) => f.done && f._id !== justDone).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')));
	const groups = $derived(
		grouped
			? [
					{ key: 'overdue', label: t.followups_overdue, list: open.filter((f) => f.due && f.due < today) },
					{ key: 'soon', label: t.followups_upcoming, list: open.filter((f) => f.due && f.due >= today) },
					{ key: 'none', label: t.followups_nodate, list: open.filter((f) => !f.due) }
				].filter((g) => g.list.length)
			: [{ key: 'all', label: '', list: open }]
	);


	let errorMsg = $state('');

	async function run(fn: () => Promise<unknown>) {
		errorMsg = '';
		try {
			await fn();
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}
	const toggle = (f: FollowUpDTO) =>
		run(async () => {
			await api(`/followups/${f._id}`, 'PATCH', { done: !f.done });
			justDone = f.done ? null : f._id;
		});
	const logIt = (f: FollowUpDTO) =>
		run(async () => {
			await api(`/followups/${f._id}`, 'PATCH', { done: true, logEvent: f.title });
			justDone = null;
		});
	async function remove(f: FollowUpDTO) {
		if (!(await confirm(t.confirm_delete_followup, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		await run(() => api(`/followups/${f._id}`, 'DELETE'));
	}

	function dueLabel(f: FollowUpDTO): { text: string; overdue: boolean } | null {
		if (!f.due) return null;
		const days = Math.round((Date.parse(f.due) - Date.parse(today)) / 86_400_000);
		const date = formatFuzzy({ precision: 'day', start: f.due, end: f.due }, lang);
		if (days < 0) return { text: fill(t.followup_overdue_by, -days), overdue: true };
		if (days === 0) return { text: t.today_label, overdue: false };
		if (days === 1) return { text: t.tomorrow, overdue: false };
		return { text: date, overdue: false };
	}
</script>

{#snippet row(f: FollowUpDTO)}
	{@const d = dueLabel(f)}
	<li class={{ done: f.done }}>
		{#if editing === f._id}
			<FollowUpForm followUp={f} {people} {lang} onsaved={() => ((editing = null), refreshAll())} oncancel={() => (editing = null)} />
		{:else}
			<button type="button" class="tick" aria-pressed={f.done} aria-label={f.done ? t.followup_reopen : t.followup_done} onclick={() => toggle(f)}>
				{#if f.done}<Check size={14} strokeWidth={3} />{/if}
			</button>
			<span class="body">
				<span class="title">{f.title}</span>
				<span class="meta">
					{#if d && !f.done}<span class={['due', { overdue: d.overdue }]}>{d.text}</span>{/if}
					{#if showPeople}
						{#each f.contactIds as id (id)}
							{@const p = personById.get(id)}
							{#if p}
								<a class="who" href={resolve('/memento/c/[id]', { id: slugParam(id, p.name) })}><Avatar file={p.photo ?? null} name={p.name} size={18} />{p.name}</a>
							{/if}
						{/each}
					{/if}
					{#if f.eventId}<a class="who" href={resolve('/memento/events/[id]', { id: f.eventId })}>{t.followup_from_event}</a>{/if}
				</span>
				{#if justDone === f._id}
					<span class="logit">
						{t.followup_log_q}
						<button type="button" class="m-btn small primary" onclick={() => logIt(f)}>{t.followup_log_yes}</button>
						<button type="button" class="m-btn small" onclick={() => (justDone = null)}>{t.followup_log_no}</button>
					</span>
				{/if}
			</span>
			<span class="tools">
				<button type="button" class="m-btn icon" aria-label="{t.edit} {f.title}" onclick={() => (editing = f._id)}><Pencil size={14} /></button>
				<button type="button" class="m-btn icon danger" aria-label="{t.delete} {f.title}" onclick={() => remove(f)}><Trash size={14} /></button>
			</span>
		{/if}
	</li>
{/snippet}

{#each groups as g (g.key)}
	{#if g.label}<h3 class={['group', g.key]}>{g.label} <span class="n">{g.list.length}</span></h3>{/if}
	<ul class="followups">
		{#each g.list as f (f._id)}{@render row(f)}{/each}
	</ul>
{/each}
{#if done.length}
	<button type="button" class="show-done" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
		{showDone ? t.hide : fill(t.followups_done_n, done.length)}
	</button>
	{#if showDone}
		<ul class="followups">
			{#each done as f (f._id)}{@render row(f)}{/each}
		</ul>
	{/if}
{/if}
{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}

<style>
	.followups {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.followups li {
		display: flex;
		gap: 0.75rem;
		align-items: flex-start;
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.followups li:has(:global(.followup-form)) {
		display: block;
		border-bottom: none;
	}
	.group {
		font-size: 0.95rem;
		margin: 1rem 0 0.25rem;
		color: var(--color-text-secondary);
	}
	.group.overdue {
		color: var(--red);
	}
	.group:first-child {
		margin-top: 0;
	}
	.n {
		font-weight: 400;
		font-size: 0.8rem;
		color: var(--color-text-tertiary);
	}
	/* A round tick box: empty while open, filled when done. */
	.tick {
		flex: 0 0 auto;
		display: grid;
		place-items: center;
		width: 1.35rem;
		height: 1.35rem;
		margin-top: 0.1rem;
		padding: 0;
		border: 2px solid var(--color-text-tertiary);
		border-radius: 50%;
		background: none;
		color: var(--color-text-on-primary);
		cursor: pointer;
		transition: background var(--transition-fast);
	}
	.tick:hover {
		border-color: var(--color-primary);
	}
	.tick[aria-pressed='true'] {
		background: var(--color-primary);
		border-color: var(--color-primary);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.title {
		line-height: 1.35;
	}
	li.done .title {
		color: var(--color-text-tertiary);
		text-decoration: line-through;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.8rem;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		align-items: center;
	}
	.due.overdue {
		color: var(--red);
		font-weight: 600;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		color: inherit;
		text-decoration: none;
	}
	.who:hover {
		color: var(--color-primary);
	}
	.logit {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.3rem;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.small {
		font-size: 0.78rem;
		padding: 0.15rem 0.6rem;
	}
	.tools {
		display: flex;
		gap: 0.2rem;
		opacity: 0.55;
	}
	li:hover .tools,
	.tools:focus-within {
		opacity: 1;
	}
	.show-done {
		margin-top: 0.6rem;
		border: none;
		background: none;
		padding: 0;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
</style>
