<script lang="ts">
	import { photoUrl, type CompanyDTO } from '#lib/memento/types.ts';
	import { theme } from '#lib/memento/theme.svelte.ts';

	/**
	 * A company's logo, inline next to its name (the name stays as text — the
	 * mark is decorative). Uses the dark-mode logo on dark pages when there is
	 * one, else whichever exists. Renders nothing without a logo.
	 */
	let { company, size = '1.2em' }: { company: Pick<CompanyDTO, 'icon' | 'iconDark'> | null | undefined; size?: string } = $props();

	// The server can't know the theme; pick after mount so hydration matches.
	let mounted = $state(false);
	$effect(() => {
		mounted = true;
	});
	const file = $derived.by(() => {
		if (!company) return '';
		const dark = mounted && theme.dark;
		return dark ? company.iconDark || company.icon : company.icon || company.iconDark;
	});
</script>

{#if file}
	<img class="mark" src={photoUrl(file)} alt="" aria-hidden="true" style:--size={size} loading="lazy" />
{/if}

<style>
	.mark {
		display: inline-block;
		width: var(--size);
		height: var(--size);
		object-fit: contain;
		vertical-align: -0.2em;
		margin-right: 0.3em;
		flex: 0 0 auto;
	}
</style>
