<script>
	/**
	 * The flat icon of an exercise, beside its name in a list. Decorative: the name
	 * says it all, so it has no text of its own.
	 *
	 * The file holds two masks side by side, the figure and its equipment
	 * (scripts/motion/lib/icons.py). They are filled here, so it fits either theme.
	 * @type {{ src: string }}
	 */
	let { src } = $props();
</script>

<span class="icon" style:--sprite="url('{src}')" aria-hidden="true"></span>

<style>
	.icon {
		position: relative;
		flex: none;
		width: 3.5rem;
		height: 3.5rem;
		/* Reaches into the row's padding, so a row with a picture is no taller than one without */
		margin-block: -0.5rem;
	}
	.icon::before,
	.icon::after {
		content: '';
		position: absolute;
		inset: 0;
		mask: var(--sprite) 0 0 / 200% 100% no-repeat;
	}
	.icon::before {
		background: light-dark(#2e3440, #eceff4);
	}
	.icon::after {
		background: var(--color-primary);
		mask-position: 100% 0;
	}
</style>
