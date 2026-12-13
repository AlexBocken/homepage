<script lang="ts">
	import { normalizeTag, tagStyle } from '#lib/memento/types.ts';
	import { fold } from '#lib/memento/text.ts';

	/**
	 * Tag / topic entry: the chosen ones as coloured chips in the field, and
	 * below it the ones already in use as a list of pills (most used first,
	 * narrowed as you type), as in the recipe search rail. Enter or comma adds
	 * what's typed; Backspace on an empty field removes the last chip.
	 */
	let {
		value = $bindable([]),
		suggestions = [],
		counts = {},
		id,
		label,
		placeholder = '',
		removeLabel,
		moreLabel = '+',
		suggestLabel = 'Suggestions'
	}: {
		value?: string[];
		/** Tags in use, most used first. */
		suggestions?: string[];
		/** Optional usage count per tag, shown on its pill. */
		counts?: Record<string, number>;
		id: string;
		label: string;
		placeholder?: string;
		removeLabel: string;
		/** Label of the "show all" pill, after the hidden count. */
		moreLabel?: string;
		/** Accessible name of the pill list. */
		suggestLabel?: string;
	} = $props();

	const PREVIEW = 12;
	let draft = $state('');
	let showAll = $state(false);

	const available = $derived.by(() => {
		const left = suggestions.filter((s) => !value.includes(s));
		const q = fold(draft).trim();
		if (!q) return left;
		const starts = left.filter((s) => fold(s).startsWith(q));
		const contains = left.filter((s) => !fold(s).startsWith(q) && fold(s).includes(q));
		return [...starts, ...contains];
	});
	const shown = $derived(showAll || draft.trim() ? available : available.slice(0, PREVIEW));

	function add(raw: string) {
		for (const part of raw.split(',')) {
			const tag = normalizeTag(part);
			if (tag && !value.includes(tag)) value = [...value, tag];
		}
		draft = '';
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' || e.key === ',') {
			if (!draft.trim()) return;
			e.preventDefault();
			add(draft);
		} else if (e.key === 'Backspace' && !draft && value.length) {
			value = value.slice(0, -1);
		}
	}
	// Leaving the whole control (not moving to one of its pills) keeps what's typed.
	function onfocusout(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		if (to && (e.currentTarget as HTMLElement).contains(to)) return;
		if (draft.trim()) add(draft);
	}
</script>

<div class="m-field" {onfocusout}>
	<label for={id}>{label}</label>
	<div class="topic-input">
		{#each value as tag (tag)}
			<span class="chip hued" style={tagStyle(tag)}>
				{tag}
				<button type="button" onclick={() => (value = value.filter((x) => x !== tag))} aria-label="{removeLabel} {tag}">×</button>
			</span>
		{/each}
		<input
			{id}
			bind:value={draft}
			{onkeydown}
			placeholder={value.length ? '' : placeholder}
			autocomplete="off"
			aria-controls="{id}-pills"
		/>
	</div>
	{#if shown.length}
		<div class="pills" id="{id}-pills" role="group" aria-label={suggestLabel}>
			{#each shown as s (s)}
				<button
					type="button"
					class="pill hued"
					style={tagStyle(s)}
					onpointerdown={(e) => e.preventDefault()}
					onclick={() => add(s)}
					>{s}{#if counts[s]}<span class="count">{counts[s]}</span>{/if}</button
				>
			{/each}
			{#if !draft.trim() && available.length > PREVIEW}
				<button type="button" class="more" onclick={() => (showAll = !showAll)}>
					{showAll ? '−' : `+ ${available.length - PREVIEW} ${moreLabel}`}
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	label {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		font-weight: 500;
	}
	.topic-input {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
		background: var(--color-bg-tertiary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		padding: 0.3rem 0.4rem;
	}
	.topic-input:focus-within {
		outline: 2px solid var(--color-primary);
		outline-offset: 1px;
	}
	.topic-input input {
		flex: 1 1 8rem;
		border: none !important;
		background: transparent !important;
		padding: 0.2rem 0.25rem !important;
		outline: none;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		padding: 0.1rem 0.25rem 0.1rem 0.6rem;
		border-radius: var(--radius-pill);
		background: var(--tag-bg);
		color: var(--tag-fg);
		font-weight: 500;
		font-size: 0.85rem;
	}
	.chip button {
		border: none;
		background: none;
		color: inherit;
		opacity: 0.7;
		cursor: pointer;
		font: inherit;
		padding: 0 0.3rem;
		border-radius: 50%;
	}
	.chip button:hover {
		color: var(--red);
	}
	/* Suggestions: the recipe rail's chip, in the tag's own colour. */
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-top: 0.45rem;
	}
	.pill {
		background: var(--tag-bg);
		color: var(--tag-fg);
		border: none;
		border-radius: var(--radius-pill);
		padding: 0.25em 0.7em;
		font: inherit;
		font-size: 0.78rem;
		cursor: pointer;
		transition:
			scale var(--transition-fast),
			background var(--transition-fast);
	}
	.pill:hover {
		scale: 1.05;
		background: color-mix(in oklch, var(--tag-solid) 30%, var(--tag-bg));
	}
	.pill .count {
		margin-inline-start: 0.35em;
		opacity: 0.65;
	}
	.more {
		background: none;
		border: none;
		padding: 0.25em 0.2em;
		font: inherit;
		font-size: 0.78rem;
		color: var(--color-primary);
		cursor: pointer;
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
