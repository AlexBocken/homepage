<script lang="ts" module>
	import type { CompanyDTO } from '#lib/memento/types.ts';

	/** Something to pick: a person (photo), a company (logo) or a project (its client's logo). */
	export interface PickItem {
		id: string;
		label: string;
		/** A second, quieter line (a role, a client). */
		sub?: string;
		/** A person: their photo file (null = initials). */
		photo?: string | null;
		/** A company (or a project's client): its logos. */
		company?: Pick<CompanyDTO, 'icon' | 'iconDark'> | null;
	}
</script>

<script lang="ts">
	import Avatar from './Avatar.svelte';
	import CompanyMark from './CompanyMark.svelte';
	import { fold } from '#lib/memento/text.ts';

	/**
	 * Type-to-pick for people, companies and projects. What's picked shows as
	 * pills in the field (with a photo or logo); below it, matching records
	 * appear as pills to click. Enter takes the first match — or, where
	 * `allowNew`, the typed name as a new record. Single or multiple.
	 */
	let {
		items,
		value = $bindable([]),
		newName = $bindable(''),
		multiple = false,
		allowNew = false,
		id,
		label,
		placeholder = '',
		removeLabel,
		newLabel = '',
		suggestLabel,
		max = 8,
		showChosen = true,
		onchange
	}: {
		items: PickItem[];
		/** Picked ids. */
		value?: string[];
		/** A typed name that matches nothing (with `allowNew`). */
		newName?: string;
		multiple?: boolean;
		allowNew?: boolean;
		id: string;
		label: string;
		placeholder?: string;
		removeLabel: string;
		/** Suffix on a new-name pill, e.g. "new". */
		newLabel?: string;
		suggestLabel: string;
		/** Suggestions shown at once. */
		max?: number;
		/** Off: the field only adds; the caller lists (and removes) what's chosen. */
		showChosen?: boolean;
		/** After the user picks or removes something. */
		onchange?: (ids: string[]) => void;
	} = $props();

	let draft = $state('');
	let focused = $state(false);

	const byId = $derived(new Map(items.map((i) => [i.id, i])));
	const picked = $derived(showChosen ? value.map((v) => byId.get(v)).filter((x): x is PickItem => !!x) : []);
	const full = $derived(!multiple && (value.length > 0 || !!newName));
	const matches = $derived.by(() => {
		const left = items.filter((i) => !value.includes(i.id));
		const q = fold(draft).trim();
		if (!q) return left;
		const hay = (i: PickItem) => fold(`${i.label} ${i.sub ?? ''}`);
		const starts = left.filter((i) => fold(i.label).startsWith(q) || fold(i.label).includes(` ${q}`));
		const rest = left.filter((i) => !starts.includes(i) && hay(i).includes(q));
		return [...starts, ...rest];
	});
	// Single pickers only suggest while you're at them; multi ones always help.
	const shown = $derived(full ? [] : (multiple || focused || draft ? matches : []).slice(0, max));
	const exact = $derived(items.some((i) => fold(i.label).trim() === fold(draft).trim()));

	function pick(item: PickItem) {
		value = multiple ? [...value, item.id] : [item.id];
		newName = '';
		draft = '';
		onchange?.(value);
	}
	function remove(itemId: string) {
		value = value.filter((v) => v !== itemId);
		onchange?.(value);
	}
	function takeDraft() {
		const name = draft.trim();
		if (!name) return;
		const hit = matches.find((i) => fold(i.label).trim() === fold(name).trim()) ?? matches[0];
		if (hit && (!allowNew || exact || fold(hit.label).startsWith(fold(name).trim()))) pick(hit);
		else if (allowNew) {
			value = [];
			newName = name;
			draft = '';
		}
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			if (!draft.trim()) return;
			e.preventDefault();
			takeDraft();
		} else if (e.key === 'Backspace' && !draft) {
			if (newName) newName = '';
			else if (value.length) value = value.slice(0, -1);
		}
	}
	function onfocusout(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		if (to && (e.currentTarget as HTMLElement).contains(to)) return;
		focused = false;
		if (allowNew && draft.trim() && !full) takeDraft();
		else draft = '';
	}
</script>

{#snippet face(item: PickItem)}
	{#if item.photo !== undefined}
		<Avatar file={item.photo} name={item.label} size={22} />
	{:else if item.company?.icon || item.company?.iconDark}
		<CompanyMark company={item.company} size="1.15em" />
	{/if}
{/snippet}

<div class="m-field picker" {onfocusout}>
	<label for={id}>{label}</label>
	<div class="box">
		{#each picked as item (item.id)}
			<span class="chosen">
				{@render face(item)}
				<span class="name">{item.label}</span>
				<button type="button" onclick={() => remove(item.id)} aria-label="{removeLabel} {item.label}">×</button>
			</span>
		{/each}
		{#if newName}
			<span class="chosen new">
				<span class="name">{newName}</span>
				{#if newLabel}<span class="tag-new">{newLabel}</span>{/if}
				<button type="button" onclick={() => (newName = '')} aria-label="{removeLabel} {newName}">×</button>
			</span>
		{/if}
		{#if !full}
			<input
				{id}
				bind:value={draft}
				{onkeydown}
				onfocus={() => (focused = true)}
				placeholder={picked.length ? '' : placeholder}
				autocomplete="off"
				aria-controls="{id}-pills"
			/>
		{/if}
	</div>
	{#if shown.length}
		<div class="pills" id="{id}-pills" role="group" aria-label={suggestLabel}>
			{#each shown as item (item.id)}
				<button type="button" class="pill" onpointerdown={(e) => e.preventDefault()} onclick={() => pick(item)}>
					{@render face(item)}
					<span>{item.label}</span>
					{#if item.sub}<small>{item.sub}</small>{/if}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	label {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		font-weight: 500;
	}
	.box {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
		min-height: 2.45rem;
		box-sizing: border-box;
		background: var(--color-bg-tertiary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		padding: 0.3rem 0.4rem;
	}
	.box:focus-within {
		outline: 2px solid var(--color-primary);
		outline-offset: 1px;
	}
	.box input {
		flex: 1 1 8rem;
		border: none !important;
		background: transparent !important;
		padding: 0.2rem 0.25rem !important;
		outline: none;
	}
	.chosen {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.15rem 0.2rem 0.15rem 0.25rem;
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		box-shadow: var(--shadow-sm);
		font-size: 0.88rem;
	}
	.chosen.new {
		padding-left: 0.6rem;
	}
	.chosen :global(.mark) {
		margin: 0 0 0 0.25rem;
	}
	.chosen .name {
		padding-left: 0.1rem;
	}
	.tag-new {
		font-size: 0.72rem;
		color: var(--color-primary);
	}
	.chosen button {
		border: none;
		background: none;
		color: var(--color-text-secondary);
		cursor: pointer;
		font: inherit;
		padding: 0 0.35rem;
	}
	.chosen button:hover {
		color: var(--red);
	}
	/* Suggestions: the tag pills' shape, neutral colour, with a face or logo. */
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-top: 0.45rem;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		border: none;
		border-radius: var(--radius-pill);
		background: var(--color-bg-tertiary);
		color: var(--color-text-primary);
		padding: 0.2rem 0.7rem 0.2rem 0.25rem;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		transition:
			scale var(--transition-fast),
			background var(--transition-fast);
	}
	.pill:not(:has(:global(.avatar), :global(.mark))) {
		padding-left: 0.7rem;
	}
	.pill :global(.mark) {
		margin: 0 0 0 0.25rem;
	}
	.pill:hover {
		scale: 1.05;
		background: var(--color-bg-elevated);
	}
	.pill small {
		color: var(--color-text-secondary);
	}
	@media (prefers-reduced-motion: reduce) {
		.pill {
			transition: none;
		}
		.pill:hover {
			scale: none;
		}
	}
</style>
