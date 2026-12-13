<script lang="ts">
	import { goto } from '$app/navigation';
	import { cubicOut } from 'svelte/easing';
	import type { Frieze, FriezeLeaf } from '#lib/faith/cccTypes.ts';
	import RollingNumber from './RollingNumber.svelte';
	import PartIcon from './PartIcon.svelte';
	import { partAccent as accent } from './parts';

	type Props = {
		frieze: Frieze;
		/** Where paragraph `n`, held by section `id`, is read. */
		hrefFor: (id: string, n: number) => string;
		label: string;
		hint: string;
		keys: string;
		/** Short names for the Parts above the strip, by Part id. */
		legends?: Record<string, string>;
		/** A span to show on the strip while the cursor is elsewhere — the
		 *  contents below point here at what an entry covers. */
		preview?: { from: number; to: number } | null;
		/** A Part's legend was chosen: open that Part in the contents. */
		onpart?: (id: string) => void;
	};
	const { frieze, hrefFor, label, hint, keys, legends = {}, preview = null, onpart }: Props = $props();

	const FIRST = $derived(frieze.leaves[0]?.from ?? 1);
	const LAST = $derived(frieze.leaves.at(-1)?.to ?? 2865);
	const COUNT = $derived(LAST - FIRST + 1);

	let n = $state(1);
	let active = $state(false);
	let band: HTMLDivElement | undefined = $state();
	let stripWidth = $state(0);

	const pct = (k: number) => ((k - FIRST) / COUNT) * 100;
	const width = (from: number, to: number) => ((to - from + 1) / COUNT) * 100;
	/** The middle of paragraph `k`, as a share of the strip. */
	const centre = (k: number) => pct(k) + width(k, k) / 2;

	/** The section holding `k` — the leaves are contiguous and sorted. */
	function leafOf(k: number) {
		const leaves = frieze.leaves;
		let lo = 0;
		let hi = leaves.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (leaves[mid].from <= k) lo = mid;
			else hi = mid - 1;
		}
		return leaves[lo];
	}
	const partOf = (k: number) => frieze.parts.find((p) => k >= p.from && k <= p.to) ?? null;

	const leaf = $derived(leafOf(n));
	const part = $derived(partOf(n));
	/** Headings between the Part and the section itself. */
	const between = (l: FriezeLeaf) => l.trail.slice(1);
	const valueText = $derived(
		`${n} — ${[part?.title, ...(leaf ? [...between(leaf), leaf.title] : [])].filter((t, i, all) => t && all.indexOf(t) === i).join(' › ')}`
	);

	/* ---- the ruler: a fine tick every 50, a longer one every 250, a numbered one every 500 ---- */
	const ticks = $derived.by(() => {
		const out: { k: number; tier: 0 | 1 | 2 }[] = [];
		for (let k = 50; k < LAST; k += 50) out.push({ k, tier: k % 500 === 0 ? 2 : k % 250 === 0 ? 1 : 0 });
		return out;
	});
	/** Ticks swell as the cursor nears them, like a lens passing over the ruler. */
	const LENS = 160;
	const swell = (k: number) => (active ? Math.max(0, 1 - Math.abs(k - n) / LENS) ** 2 : 0);

	/* ---- the section card that follows the cursor ---- */
	/** Which way the cursor last crossed into another section: 1 on, -1 back. */
	let dir = $state(1);

	/** Set while the cursor sweeps across sections faster than anything could
	 *  animate: the wheels, slides and resizing then snap instead of piling up,
	 *  and play again once the cursor slows down. */
	let fast = $state(false);
	let lastCrossing = 0;
	let calm: ReturnType<typeof setTimeout> | undefined;
	const FAST_MS = 100;

	function place(k: number) {
		const before = leafOf(n);
		n = Math.min(LAST, Math.max(FIRST, k));
		const after = leafOf(n);
		if (after !== before) {
			dir = after.from > before.from ? 1 : -1;
			const now = performance.now();
			if (now - lastCrossing < FAST_MS) fast = true;
			lastCrossing = now;
			clearTimeout(calm);
			calm = setTimeout(() => (fast = false), FAST_MS + 40);
		}
		active = true;
	}
	function rest() {
		cancelAnimationFrame(frame);
		frame = 0;
		active = false;
	}

	// Pointer events can outrun the screen; only the last one each frame counts.
	let frame = 0;
	let pendingX = 0;
	function follow(clientX: number) {
		pendingX = clientX;
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			place(at(pendingX));
		});
	}
	/** The text's own height; the card eases to it instead of jumping. */
	let contentHeight = $state(0);

	/** The cursor's x in px along the strip; what follows it moves by transform. */
	const cursorX = $derived((centre(n) / 100) * stripWidth);
	/** The number pill, kept from running off either end. */
	const tipX = $derived(Math.min(Math.max(cursorX, 20), Math.max(20, stripWidth - 20)));

	const CARD_W = 336;
	const cardWidth = $derived(Math.min(CARD_W, stripWidth || CARD_W));
	/** The card's centre in px, kept inside the strip so it is never cut. */
	const cardX = $derived.by(() => {
		const half = cardWidth / 2;
		return Math.min(Math.max(cursorX, half), Math.max(half, stripWidth - half));
	});

	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** New text slides in from the side the cursor is heading to, as the strip
	 *  itself runs: moving on, it comes from the right; going back, from the left. */
	function slide(_node: Element, { dir }: { dir: number }) {
		return { duration: still() || fast ? 0 : 200, easing: cubicOut, css: (t: number, u: number) => `opacity: ${t}; transform: translateX(${u * 10 * dir}px)` };
	}
	function fade(_node: Element) {
		return { duration: still() ? 0 : 140, css: (t: number) => `opacity: ${t}` };
	}

	/* ---- input ---- */
	function at(clientX: number) {
		if (!band) return n;
		const rect = band.getBoundingClientRect();
		if (rect.width <= 0) return n;
		const frac = Math.min(1 - 1 / COUNT, Math.max(0, (clientX - rect.left) / rect.width));
		return FIRST + Math.floor(frac * COUNT);
	}

	function open() {
		const target = leafOf(n);
		// `hrefFor` is built with `resolve()` by the page that owns the route.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		if (target) goto(hrefFor(target.id, n));
	}

	// A touch scrubs while the finger is down and opens where it is lifted;
	// a vertical scroll steals the pointer (`pointercancel`) and opens nothing.
	let touch: number | null = null;
	/** When a touch last opened something, so the click that trails it is ignored. */
	let touchedAt = 0;

	function onpointerdown(e: PointerEvent) {
		if (e.pointerType === 'mouse' || !e.isPrimary) return;
		touch = e.pointerId;
		band?.setPointerCapture?.(e.pointerId);
		place(at(e.clientX));
	}
	function onpointermove(e: PointerEvent) {
		if (e.pointerType === 'mouse' || e.pointerId === touch) follow(e.clientX);
	}
	function onpointerup(e: PointerEvent) {
		if (e.pointerId !== touch) return;
		touch = null;
		touchedAt = performance.now();
		place(at(e.clientX));
		open();
	}
	function onpointercancel(e: PointerEvent) {
		if (e.pointerId !== touch) return;
		touch = null;
		rest();
	}
	function onpointerleave(e: PointerEvent) {
		if (e.pointerType === 'mouse' && document.activeElement !== band) rest();
	}
	function onclick(e: MouseEvent) {
		// Touch already opened on release; a click that follows it is the same tap.
		if (performance.now() - touchedAt < 700) return;
		place(at(e.clientX));
		open();
	}

	const step = place;
	function onkeydown(e: KeyboardEvent) {
		const big = e.shiftKey ? 10 : 1;
		switch (e.key) {
			case 'ArrowRight':
			case 'ArrowUp':
				step(n + big);
				break;
			case 'ArrowLeft':
			case 'ArrowDown':
				step(n - big);
				break;
			case 'PageDown': {
				const i = frieze.leaves.indexOf(leafOf(n));
				step(frieze.leaves[i + 1]?.from ?? LAST);
				break;
			}
			case 'PageUp': {
				const cur = leafOf(n);
				const i = frieze.leaves.indexOf(cur);
				step(n > cur.from ? cur.from : (frieze.leaves[i - 1]?.from ?? FIRST));
				break;
			}
			case 'Home':
				step(FIRST);
				break;
			case 'End':
				step(LAST);
				break;
			case 'Enter':
				open();
				break;
			default:
				return;
		}
		e.preventDefault();
	}
</script>

<div class="frieze-wrap" class:is-hot={active} class:fast style:--accent={accent(part?.id)}>
	<div class="labels">
		{#each frieze.parts as p (p.id)}
			{#if width(p.from, p.to) > 5}
				<a
					class="label named"
					class:current={active && part?.id === p.id}
					href="#teil-{p.id}"
					aria-label={p.title}
					style:flex-basis="{width(p.from, p.to)}%"
					style:--tone={accent(p.id)}
					onclick={(e) => {
						if (!onpart) return;
						e.preventDefault();
						onpart(p.id);
					}}
				>
					<span class="icon"><PartIcon id={p.id} /></span>
					<span class="name">{legends[p.id] ?? p.title}</span>
				</a>
			{:else}
				<span class="label" style:flex-basis="{width(p.from, p.to)}%"></span>
			{/if}
		{/each}
	</div>

	<div class="stage" bind:clientWidth={stripWidth}>
		<div
			class="band"
			bind:this={band}
			role="slider"
			tabindex="0"
			aria-label={label}
			aria-valuemin={FIRST}
			aria-valuemax={LAST}
			aria-valuenow={n}
			aria-valuetext={valueText}
			{onpointerdown}
			{onpointermove}
			{onpointerup}
			{onpointercancel}
			{onpointerleave}
			{onclick}
			{onkeydown}
			onfocus={() => place(n)}
			onblur={rest}
		>
			{#each frieze.parts as p (p.id)}
				<div
					class="region"
					class:current={active && part?.id === p.id}
					style:left="{pct(p.from)}%"
					style:width="{width(p.from, p.to)}%"
					style:--tone={accent(p.id)}
				></div>
			{/each}

			{#if !active && preview}
				<div
					class="preview"
					style:left="{pct(preview.from)}%"
					style:width="{width(preview.from, preview.to)}%"
					style:--tone={accent(partOf(preview.from)?.id)}
				></div>
			{/if}
			{#if active && leaf}
				<div class="section" style:left="{pct(leaf.from)}%" style:width="{width(leaf.from, leaf.to)}%"></div>
			{/if}

			{#each ticks as t (t.k)}
				<span class="tick tier-{t.tier}" style:left="{pct(t.k)}%" style:--swell={swell(t.k)}>
					{#if t.tier === 2}<span class="tick-n">{t.k}</span>{/if}
				</span>
			{/each}
			<span class="end start">{FIRST}</span>
			<span class="end last">{LAST}</span>

			<span class="mark" style:transform="translateX({cursorX}px)"></span>
			<span class="tip" style:transform="translateX({tipX}px)">{n}</span>
		</div>

		<!-- The section under the cursor, in one card that follows it along the strip.
		     The card stays put and only resizes; its text is what changes. -->
		{#if active && leaf}
			{@const isPart = part?.title === leaf.title}
			<div
				class="card"
				aria-hidden="true"
				style:transform="translateX({cardX}px)"
				style:width="{cardWidth}px"
				style:--tone={accent(part?.id)}
				transition:fade
			>
				<div class="clip" style:height={contentHeight ? `${contentHeight}px` : 'auto'}>
					<div class="content" bind:clientHeight={contentHeight}>
						<!-- Each piece moves only when its own text changes: the Part holds
						     still inside its Part, a heading only when that heading changes,
						     and the numbers turn their wheels. -->
						<div class="text">
							<span class="card-head">
								<span class="dot"></span>
								{#key part?.id}<span class="card-part" in:slide={{ dir }}>{part?.title ?? ''}</span>{/key}
								<span class="card-range">
									<RollingNumber value={leaf.from} up={dir > 0} instant={fast} />
									{#if leaf.to !== leaf.from}<span class="dash">–</span><RollingNumber value={leaf.to} up={dir > 0} instant={fast} />{/if}
								</span>
							</span>
							{#if !isPart}
								{@const segs = between(leaf)}
								{#if segs.length}
									<span class="card-trail">
										<!-- Keyed by the path down to it, so a heading that recurs
										     under another parent still counts as new. -->
										{#each segs as seg, i (segs.slice(0, i + 1).join('\u0000'))}
											<span class="seg" in:slide={{ dir }}>{seg}</span>
										{/each}
									</span>
								{/if}
								{#key leaf.id}<span class="card-title" in:slide={{ dir }}>{leaf.title}</span>{/key}
							{/if}
						</div>
					</div>
				</div>
			</div>
		{/if}
	</div>

	<div class="help">
		<p class="hint">{hint}</p>
		<p class="keys">{keys}</p>
	</div>
</div>

<style>
	.frieze-wrap {
		margin: 0 auto 2.5rem;
		user-select: none;
	}
	.stage {
		position: relative;
		margin-top: 2.8rem;
	}
	.band {
		position: relative;
		height: 3rem;
		cursor: pointer;
		touch-action: pan-y;
		border-radius: var(--radius-sm);
		outline: none;
	}
	.band:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 4px;
	}

	/* ---- the Parts as regions ---- */
	.region {
		position: absolute;
		top: 0;
		bottom: 0;
		background: color-mix(in oklab, var(--tone) 20%, transparent);
		border-left: 1px solid var(--color-bg-primary);
		transition: background var(--transition-normal);
	}
	.region.current {
		background: color-mix(in oklab, var(--tone) 36%, transparent);
	}
	/* The section under the cursor, so a run of numbers reads as one place. */
	.section {
		position: absolute;
		top: 0;
		bottom: 0;
		min-width: 2px;
		background: color-mix(in oklab, var(--accent) 45%, transparent);
		pointer-events: none;
		transition:
			left 120ms ease-out,
			width 120ms ease-out;
	}

	/* What an entry in the contents covers, while it is pointed at down there. */
	.preview {
		position: absolute;
		top: -3px;
		bottom: -3px;
		min-width: 3px;
		border-radius: 2px;
		background: color-mix(in oklab, var(--tone) 50%, transparent);
		box-shadow: 0 0 0 1.5px var(--tone);
		pointer-events: none;
	}

	/* ---- the ruler ---- */
	.tick {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 0;
		pointer-events: none;
		--swell: 0;
	}
	.tick::before {
		content: '';
		position: absolute;
		left: 0;
		top: 50%;
		width: 1px;
		height: 0.4rem;
		translate: -50% -50%;
		scale: 1 calc(1 + var(--swell) * 2.2);
		background: var(--color-text-tertiary);
		opacity: calc(0.45 + var(--swell) * 0.55);
		transition:
			scale 140ms ease-out,
			opacity 140ms ease-out;
	}
	.tier-1::before {
		height: 1.4rem;
		scale: 1 calc(1 + var(--swell) * 0.6);
		opacity: calc(0.65 + var(--swell) * 0.35);
	}
	.tier-2::before {
		width: 1.5px;
		height: calc(100% + 0.8rem);
		scale: 1 calc(1 + var(--swell) * 0.15);
		opacity: 0.85;
	}
	.tick-n,
	.end {
		position: absolute;
		bottom: calc(100% + 0.55rem);
		font-size: 0.7rem;
		color: var(--color-text-tertiary);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		translate: -50% 0;
		transition: opacity var(--transition-fast);
	}
	.end.start {
		left: 0;
		translate: 0 0;
	}
	.end.last {
		right: 0;
		translate: 0 0;
	}

	/* ---- the cursor: a mark through the strip, its number in a pill above ---- */
	.mark,
	.tip {
		position: absolute;
		left: 0;
		opacity: 0;
		pointer-events: none;
		transition:
			opacity var(--transition-fast),
			transform 60ms ease-out;
	}
	.mark {
		top: -0.4rem;
		bottom: -0.4rem;
		width: 2px;
		translate: -50% 0;
		background: var(--color-text-primary);
		border-radius: 1px;
	}
	.tip {
		bottom: calc(100% + 0.65rem);
		translate: -50% 0;
		z-index: 3;
		padding: 0.12rem 0.6rem;
		border-radius: var(--radius-pill);
		background: var(--color-text-primary);
		color: var(--color-bg-primary);
		font-size: var(--text-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		box-shadow: var(--shadow-md);
	}
	.is-hot .mark,
	.is-hot .tip {
		opacity: 1;
	}
	.is-hot .tick-n,
	.is-hot .end {
		opacity: 0.3;
	}

	/* ---- the section card, below the strip ---- */
	.card {
		position: absolute;
		top: calc(100% + 1.15rem);
		translate: -50% 0;
		z-index: 4;
		pointer-events: none;
		padding: 0.55rem 1rem 0.6rem;
		border-radius: var(--radius-lg);
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		border: 1px solid var(--glass-border);
		box-shadow: 0 4px 24px var(--glass-shadow);
		left: 0;
		transition: transform 90ms ease-out;
	}
	.clip {
		overflow: hidden;
		transition: height 180ms ease-out;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.card-head {
		display: flex;
		align-items: baseline;
		gap: 0.45rem;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.dot {
		flex: none;
		align-self: center;
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--tone);
		transition: background var(--transition-normal);
	}
	.card-part {
		flex: 1;
		font-weight: 600;
	}
	.card-range {
		flex: none;
		align-self: center;
		display: inline-flex;
		align-items: center;
		color: var(--color-text-tertiary);
	}
	.dash {
		padding-inline: 0.15em;
	}
	.card-trail {
		font-size: 0.75rem;
		line-height: 1.35;
		color: var(--color-text-tertiary);
	}
	/* Inline blocks so each heading can slide on its own. */
	.seg {
		display: inline-block;
	}
	.seg + .seg::before {
		content: '›';
		margin-inline: 0.35em;
	}
	.card-title {
		font-size: var(--text-sm);
		font-weight: 600;
		line-height: 1.35;
		color: var(--color-text-primary);
	}

	/* ---- the Parts' names, above the strip so the section card never covers them ---- */
	.labels {
		display: flex;
		align-items: flex-end;
		transition: opacity var(--transition-normal);
	}
	.label {
		flex: 0 0 auto;
		box-sizing: border-box;
		min-width: 0;
		padding: 0 0.35rem 0.25rem;
		font-size: var(--text-sm);
		line-height: 1.3;
		color: var(--color-text-secondary);
		overflow-wrap: anywhere;
		hyphens: auto;
		transition: color var(--transition-fast);
	}
	/* The Prologue is a sliver with no name; padding would widen it and push
	   every name after it off its region. */
	.label:not(.named) {
		padding: 0;
	}
	.label.named {
		border-bottom: 2px solid var(--tone);
	}
	/* Matching app.css's `a:not(:visited)` shape so the link colour can't win. */
	.label:not(:visited),
	.label:visited {
		color: var(--color-text-secondary);
		text-decoration: none;
	}
	.label.named:hover,
	.label.named:focus-visible,
	.label.current:not(:visited),
	.label.current:visited {
		color: var(--color-text-primary);
	}
	.label.named {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.icon {
		flex: none;
		display: inline-flex;
		color: var(--tone);
	}

	/* What the strip is for, under it while it rests; the card covers it in use. */
	.help {
		min-height: 4.5rem;
		margin-top: 0.9rem;
		text-align: center;
		transition: opacity var(--transition-normal);
	}
	.is-hot .help {
		opacity: 0;
	}
	.hint {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
	.keys {
		margin: 0.3rem 0 0;
		font-size: 0.75rem;
		color: var(--color-text-tertiary);
	}

	@media (hover: none) {
		.keys {
			display: none;
		}
	}
	/* A finger covers what is under it, so on touch the card rides above the
	   number instead, and the mark thickens into a handle. */
	@media (pointer: coarse) {
		.card {
			top: auto;
			bottom: calc(100% + 3.2rem);
		}
		.mark {
			width: 7px;
			top: -0.7rem;
			bottom: -0.35rem;
			border-radius: 4px;
		}
		.tip {
			bottom: calc(100% + 1rem);
			padding: 0.3rem 0.8rem;
			font-size: var(--text-base);
		}
		.is-hot .help {
			opacity: 1;
		}
		.is-hot .labels {
			opacity: 0.35;
		}
	}
	@media (max-width: 560px) {
		.band {
			height: 2.5rem;
		}
		/* Too narrow for the names: the icons stand alone. */
		.name {
			display: none;
		}
		.label.named {
			justify-content: center;
		}
	}
	/* Sweeping fast: the section highlight and card size snap rather than chase. */
	.fast .section,
	.fast .clip {
		transition: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.card,
		.clip,
		.mark,
		.tip,
		.section,
		.tick::before {
			transition: none;
		}
	}
</style>
