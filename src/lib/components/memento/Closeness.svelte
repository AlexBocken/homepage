<script lang="ts">
	/** Closeness 1–5 as five pips, filled up to the value. */
	let { value, label }: { value: number; label: string } = $props();
</script>

<span class="pips" role="img" aria-label={label}>
	{#each [1, 2, 3, 4, 5] as n (n)}<span class={['pip', { on: n <= value }]}></span>{/each}
</span>

<style>
	.pips {
		display: inline-flex;
		gap: 0.25rem;
		vertical-align: middle;
	}
	.pip {
		width: 0.95rem;
		height: 0.4rem;
		border-radius: var(--radius-pill);
		background: var(--color-bg-elevated);
	}
	.pip.on {
		background: var(--color-primary);
	}
</style>
