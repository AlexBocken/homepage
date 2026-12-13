<script lang="ts">
	import { photoUrl, type CompanyDTO } from '#lib/memento/types.ts';
	import { theme } from '#lib/memento/theme.svelte.ts';

	/**
	 * A company's logo, inline next to its name (the name stays as text — the
	 * mark is decorative). Uses the dark-mode logo on dark pages when there is
	 * one, else whichever exists. Renders nothing without a logo.
	 * `size` is the height; the width follows the logo, so a wordmark is as
	 * tall (and legible) as a square icon instead of shrinking into a square box.
	 */
	let { company, size = '1.6em' }: { company: Pick<CompanyDTO, 'icon' | 'iconDark'> | null | undefined; size?: string } = $props();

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
		height: var(--size);
		width: auto;
		/* Only a guard against extreme banners; contain keeps those undistorted. */
		max-width: calc(var(--size) * 5);
		object-fit: contain;
		vertical-align: middle;
		/* Don't let a tall mark push the line apart. */
		margin-block: -0.3em;
		margin-right: 0.35em;
		flex: 0 0 auto;
	}
</style>
