<script>
	/**
	 * The flat icon of an exercise, beside its name in a list. Decorative: the name
	 * says it all, so it has no text of its own.
	 *
	 * It has two outlines, the figure and its equipment (scripts/motion/lib/icons.py),
	 * filled here, so it fits either theme. `src` points into the file with all icons;
	 * `icon` is the outlines themselves, for those that shouldn't wait for it.
	 * @type {{ src?: string, icon?: import('#lib/fitness/exerciseMotion.ts').ExerciseIcon }}
	 */
	let { src, icon } = $props();
</script>

<svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
	{#if icon}
		<path class="figure" d={icon.figure} />
		{#if icon.gear}<path class="gear" d={icon.gear} />{/if}
	{:else if src}
		<use class="figure" href={src} />
		<use class="gear" href="{src}.gear" />
	{/if}
</svg>

<style>
	.icon {
		flex: none;
		width: var(--icon-size, 3.5rem);
		height: var(--icon-size, 3.5rem);
		/* Reaches into the row's padding, so a row with a picture is no taller than one without */
		margin-block: -0.5rem;
	}
	.figure {
		fill: light-dark(#2e3440, #eceff4);
	}
	.gear {
		fill: var(--color-primary);
	}
</style>
