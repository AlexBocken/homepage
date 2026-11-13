<script lang="ts">
	type Props = {
		value: number;
		/** Which way the count went: the wheels turn forward when it rose, back when it fell. */
		up: boolean;
		/** Snap to the value instead of turning — for when it changes faster than a turn takes. */
		instant?: boolean;
	};
	const { value, up, instant = false }: Props = $props();

	const FACES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

	/** How far each wheel has turned, in digits, by its place from the right.
	 *  It only ever adds the step to the next digit in the direction of travel,
	 *  so 9 → 0 turns on through the gap instead of spinning back past 8…1.
	 *  Plain on purpose: it is the memory the derived below reads and leaves,
	 *  not state anything should re-render on. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const turned = new Map<number, { digit: number; steps: number }>();

	const wheels = $derived.by(() => {
		const chars = String(value).split('');
		const out = chars.map((ch, i) => {
			const place = chars.length - 1 - i;
			const digit = Number(ch);
			const before = turned.get(place);
			let steps = digit;
			if (before) {
				const forward = (digit - before.digit + 10) % 10;
				steps = before.steps + (up ? forward : forward && forward - 10);
			}
			turned.set(place, { digit, steps });
			return { place, steps };
		});
		// A place that is gone (1000 → 999) starts afresh if it comes back.
		for (const place of turned.keys()) if (place >= chars.length) turned.delete(place);
		return out;
	});
</script>

<span class="number" class:instant aria-label={String(value)}>
	{#each wheels as wheel (wheel.place)}
		<span class="window" aria-hidden="true">
			<span class="drum" style:--steps={wheel.steps}>
				{#each FACES as face (face)}
					<span class="face" style:--face={face}>{face}</span>
				{/each}
			</span>
		</span>
	{/each}
</span>

<style>
	.number {
		display: inline-flex;
		align-items: center;
		font-variant-numeric: tabular-nums;
	}
	/* One digit's window onto its wheel: a slice of the drum's face, with
	   enough perspective that the turning digits curve away top and bottom. */
	.window {
		--h: 1.25em;
		position: relative;
		display: block;
		width: 1ch;
		height: var(--h);
		overflow: hidden;
		perspective: 6em;
		mask-image: linear-gradient(transparent, #000 10%, #000 90%, transparent);
	}
	/* Ten faces round a drum: the radius that makes ten faces of height --h meet. */
	.drum {
		--r: calc(var(--h) * 1.539);
		position: absolute;
		inset: 0;
		transform-style: preserve-3d;
		transform: translateZ(calc(var(--r) * -1)) rotateX(calc(var(--steps) * 36deg));
		transition: transform 380ms cubic-bezier(0.22, 0.9, 0.3, 1);
	}
	.face {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		line-height: var(--h);
		backface-visibility: hidden;
		transform: rotateX(calc(var(--face) * -36deg)) translateZ(var(--r));
	}
	.instant .drum {
		transition: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.drum {
			transition: none;
		}
	}
</style>
