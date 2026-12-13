<script lang="ts">
	import { renderMarkdown } from '#lib/memento/markdown.ts';

	/** Notes as light Markdown (escaped first — see markdown.ts — so {@html} is safe). */
	let { text, class: cls = '' }: { text: string; class?: string } = $props();
	const html = $derived(renderMarkdown(text));
</script>

<div class={['md', cls]}>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- renderMarkdown escapes all input before adding its own tags -->
	{@html html}
</div>

<style>
	.md {
		line-height: 1.55;
		max-width: 65ch;
		overflow-wrap: anywhere;
	}
	.md :global(p),
	.md :global(ul),
	.md :global(ol),
	.md :global(blockquote) {
		margin: 0 0 0.6em;
	}
	.md :global(:last-child) {
		margin-bottom: 0;
	}
	.md :global(h3),
	.md :global(h4),
	.md :global(h5) {
		font-size: 1rem;
		margin: 0.9em 0 0.3em;
	}
	.md :global(ul),
	.md :global(ol) {
		padding-left: 1.3em;
	}
	.md :global(blockquote) {
		padding-left: 0.8em;
		border-left: 3px solid var(--color-border);
		color: var(--color-text-secondary);
		font-style: italic;
	}
	.md :global(code) {
		font-size: 0.9em;
		padding: 0.05em 0.3em;
		border-radius: var(--radius-sm);
		background: var(--color-bg-tertiary);
	}
	.md :global(a) {
		color: var(--color-primary);
	}
</style>
