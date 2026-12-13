<script lang="ts">
	import type { Snippet } from 'svelte';
	import Avatar from './Avatar.svelte';
	import CompanyMark from './CompanyMark.svelte';
	import type { CompanyDTO } from '#lib/memento/types.ts';

	/**
	 * An instant-photo print of a person: the face, then the name written in the
	 * wide bottom margin. Faces come first because they're what you remember.
	 */
	let {
		href,
		name,
		file = null,
		src = null,
		line = '',
		muted = false,
		lineCompany = null,
		children
	}: {
		/** Without one the print is not a link (me, who has no contact page). */
		href?: string | null;
		name: string;
		file?: string | null;
		/** A full image URL instead of `file`. */
		src?: string | null;
		line?: string;
		muted?: boolean;
		/** The company the line names, for its logo. */
		lineCompany?: Pick<CompanyDTO, 'icon' | 'iconDark'> | null;
		children?: Snippet;
	} = $props();
</script>

{#snippet body()}
	<Avatar {file} {src} {name} size={0} shape="square" />
	<span class="caption">
		<span class="name">{name}</span>
		{#if line}<span class="line"><CompanyMark company={lineCompany} size="1.5em" />{line}</span>{/if}
		{@render children?.()}
	</span>
{/snippet}

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolve()d hrefs -->
	<a class={['print', { muted }]} {href} aria-label={name}>{@render body()}</a>
{:else}
	<div class={['print', 'static', { muted }]}>{@render body()}</div>
{/if}

<style>
	.print {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding: 0.5rem 0.5rem 0.7rem;
		background: var(--color-surface);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		transition:
			scale var(--transition-normal),
			box-shadow var(--transition-normal);
	}
	.print:not(.static):hover {
		scale: 1.02;
		box-shadow: var(--shadow-hover);
	}
	.print.muted :global(.avatar) {
		filter: grayscale(1);
		opacity: 0.7;
	}
	.caption {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding-inline: 0.15rem;
		min-width: 0;
	}
	.name {
		font-family: var(--m-serif, serif);
		font-size: 1.05rem;
		font-weight: 600;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.line {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		line-height: 1.35;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}
	@media (prefers-reduced-motion: reduce) {
		.print {
			transition: none;
		}
		.print:hover {
			scale: none;
		}
	}
</style>
