<script>
	/**
	 * Switches between views of one page: a rounded bar, the chosen one filled.
	 * `compact` spells out only that one and leaves the others at their icons.
	 * @type {{
	 *   options: { value: string, label: string, icon?: import('svelte').Component<any> }[],
	 *   value: string,
	 *   label: string,
	 *   compact?: boolean,
	 *   onchange?: (value: string) => void
	 * }}
	 */
	let { options, value = $bindable(), label, compact = false, onchange } = $props();

	/** @param {string} next */
	function choose(next) {
		value = next;
		onchange?.(next);
	}
</script>

<div class="pill-tabs" class:compact role="group" aria-label={label}>
	{#each options as option (option.value)}
		{@const Icon = option.icon}
		<button
			type="button"
			class:active={value === option.value}
			aria-pressed={value === option.value}
			title={compact && value !== option.value ? option.label : undefined}
			onclick={() => choose(option.value)}
		>
			{#if Icon}<Icon size={compact ? 16 : 13} />{/if}
			<span>{option.label}</span>
		</button>
	{/each}
</div>

<style>
	.pill-tabs {
		position: relative;
		display: flex;
		gap: 0.25rem;
		padding: 0.2rem;
		/* A tint, so that the bar also shows on a card or in a dialog */
		background: color-mix(in srgb, var(--color-text-primary) 8%, transparent);
		border-radius: var(--radius-pill);
	}
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		/* Even widths where there is room, else each as much as its word needs */
		flex: 1 1 4.5rem;
		min-width: min-content;
		padding: 0.45rem 0.35rem;
		border: none;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--color-text-secondary);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
		transition: background var(--transition-fast), color var(--transition-fast);
		-webkit-tap-highlight-color: transparent;
	}
	.compact button {
		flex: 1 1 2.5rem;
		min-height: 2rem;
		transition: background var(--transition-fast), color var(--transition-fast), flex-grow var(--transition-normal);
	}
	.compact button.active {
		flex-grow: 5;
	}
	/* Still there for screen readers */
	.compact button:not(.active) span {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	button:hover {
		color: var(--color-text-primary);
	}
	button.active {
		background: var(--color-primary);
		color: var(--color-text-on-primary);
	}
	button:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
</style>
