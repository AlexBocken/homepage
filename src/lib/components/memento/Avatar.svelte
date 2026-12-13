<script lang="ts">
	import { photoUrl } from '#lib/memento/types.ts';

	/**
	 * A face, or — without a photo — the person's initials on a tint picked
	 * from their name, so a photo-less wall still has recognisable tiles.
	 * `size` 0 fills the parent's width (square).
	 */
	let {
		file = null,
		name,
		size = 48,
		shape = 'round',
		thumb = true,
		/** A full image URL instead of a memento photo file (my own account avatar). */
		src = null
	}: { file?: string | null; name: string; size?: number; shape?: 'round' | 'square'; thumb?: boolean; src?: string | null } = $props();
	let failed = $state(false);
	const url = $derived(src && !failed ? src : file ? photoUrl(file, thumb) : null);

	const HUES = ['--nord7', '--nord8', '--nord9', '--nord10', '--nord11', '--nord12', '--nord13', '--nord14', '--nord15'];
	const hue = $derived.by(() => {
		let h = 0;
		for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
		return `var(${HUES[h % HUES.length]})`;
	});
	const initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase() ?? '')
			.join('') || '?'
	);
	const dim = $derived(size ? `${size}px` : '100%');
</script>

{#if url}
	<img
		class={['avatar', shape]}
		src={url}
		onerror={() => (failed = true)}
		alt={name}
		width={size || undefined}
		height={size || undefined}
		style:--dim={dim}
		loading="lazy"
	/>
{:else}
	<span class={['avatar', 'initials', shape]} style:--dim={dim} style:--hue={hue} style:--fs={size ? `${size * 0.38}px` : '2.4rem'} aria-hidden="true"
		>{initials}</span
	>
{/if}

<style>
	.avatar {
		width: var(--dim);
		height: auto;
		aspect-ratio: 1;
		object-fit: cover;
		flex: 0 0 auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: var(--color-bg-elevated);
	}
	.round {
		border-radius: 50%;
	}
	.square {
		border-radius: 2px;
	}
	.initials {
		background: color-mix(in srgb, var(--hue) 30%, var(--color-bg-tertiary));
		color: color-mix(in srgb, var(--hue) 55%, var(--color-text-primary));
		font-family: var(--m-serif, serif);
		font-weight: 600;
		font-size: var(--fs);
		letter-spacing: 0.02em;
		user-select: none;
		/* Centre the capitals themselves, not the serif's tall line box: trim
		   the box to cap height where supported, else at least drop the extra
		   leading. */
		line-height: 1;
		text-box: trim-both cap alphabetic;
	}
</style>
