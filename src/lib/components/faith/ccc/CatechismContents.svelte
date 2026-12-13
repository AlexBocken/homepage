<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import type { TocNode } from '#lib/faith/cccTypes.ts';
	import PartIcon from './PartIcon.svelte';
	import { partAccent } from './parts';

	type Span = { from: number; to: number };
	type Props = {
		toc: TocNode[];
		/** Where section `id` is read. */
		hrefFor: (id: string) => string;
		/** The Part shown open; one at a time, like the strip it mirrors. */
		openPart?: string | null;
		/** What the entry under the pointer or focus covers, or null. */
		onpreview?: (span: Span | null) => void;
		preview?: Span | null;
		/** The link to a Part's own opening paragraphs. */
		introLabel: string;
		label: string;
	};
	let { toc, hrefFor, openPart = $bindable(null), onpreview, preview = null, introLabel, label }: Props = $props();

	const FIRST = $derived(toc[0]?.span[0] ?? 1);
	const LAST = $derived(toc.at(-1)?.span[1] ?? 2865);
	const COUNT = $derived(LAST - FIRST + 1);
	const pct = (k: number) => ((k - FIRST) / COUNT) * 100;
	const width = (from: number, to: number) => ((to - from + 1) / COUNT) * 100;
	const spanText = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a}–${b}`);
	/** The preview, when it falls inside this Part — for the Part's own bar. */
	const within = (p: TocNode) => (preview && preview.from >= p.span[0] && preview.to <= p.span[1] ? preview : null);

	// One listener for the whole list: whatever carries a span is previewed.
	function point(e: Event) {
		const el = (e.target as Element | null)?.closest<HTMLElement>('[data-from]');
		onpreview?.(el ? { from: Number(el.dataset.from), to: Number(el.dataset.to) } : null);
	}
	const clear = () => onpreview?.(null);

	function ontoggle(id: string, e: Event) {
		const open = (e.currentTarget as HTMLDetailsElement).open;
		if (open) openPart = id;
		else if (openPart === id) openPart = null;
	}
</script>

{#snippet entry(node: TocNode)}
	{#if node.children.length}
		<!-- A heading that gathers entries: its own paragraphs, if any, make it a link. -->
		<div class="group">
			<p class="group-head">
				{#if node.label}<span class="lbl">{node.label}</span>{/if}
				{#if node.range}
					<a href={hrefFor(node.id)} data-from={node.span[0]} data-to={node.span[1]}>{node.title}</a>
				{:else}
					<span data-from={node.span[0]} data-to={node.span[1]}>{node.title}</span>
				{/if}
				<span class="n">{node.span[0]}</span>
			</p>
			<ul>
				{#each node.children as child (child.id)}
					<li>{@render entry(child)}</li>
				{/each}
			</ul>
		</div>
	{:else}
		<a class="row" href={hrefFor(node.id)} data-from={node.span[0]} data-to={node.span[1]}>
			{#if node.label}<span class="lbl">{node.label}</span>{/if}
			<span class="t">{node.title}</span>
			<span class="n">{node.span[0]}</span>
		</a>
	{/if}
{/snippet}

{#snippet bar(p: TocNode)}
	{@const peek = within(p)}
	<span class="bar" aria-hidden="true">
		<span class="fill" style:left="{pct(p.span[0])}%" style:width="{width(p.span[0], p.span[1])}%"></span>
		{#if peek}
			<span class="peek" style:left="{pct(peek.from)}%" style:width="{width(peek.from, peek.to)}%"></span>
		{/if}
	</span>
{/snippet}

<nav class="contents" aria-label={label} onpointerover={point} onpointerleave={clear} onfocusin={point} onfocusout={clear}>
	{#each toc as p (p.id)}
		{#if p.children.length === 0}
			<!-- The Prologue: nothing to open, so the row is the link. -->
			<a class="part solo" href={hrefFor(p.id)} style:--tone={partAccent(p.id)} data-from={p.span[0]} data-to={p.span[1]}>
				<span class="icon"><span class="dot"></span></span>
				<span class="head"><span class="title">{p.title}</span></span>
				{@render bar(p)}
				<span class="range">{spanText(p.span)}</span>
				<span class="chev"></span>
			</a>
		{:else}
			<details class="part" id="teil-{p.id}" open={openPart === p.id} ontoggle={(e) => ontoggle(p.id, e)} style:--tone={partAccent(p.id)}>
				<summary data-from={p.span[0]} data-to={p.span[1]}>
					<span class="icon"><PartIcon id={p.id} size={18} /></span>
					<span class="head">
						{#if p.label}<span class="lbl">{p.label}</span>{/if}
						<span class="title">{p.title}</span>
					</span>
					{@render bar(p)}
					<span class="range">{spanText(p.span)}</span>
					<span class="chev"><ChevronDown size={18} aria-hidden="true" /></span>
				</summary>

				<div class="panel">
					{#if p.range}
						<a class="row intro" href={hrefFor(p.id)} data-from={p.range[0]} data-to={p.range[1]}>
							<span class="t">{introLabel}</span>
							<span class="n">{p.range[0]}</span>
						</a>
					{/if}
					<div class="columns">
						{#each p.children as section (section.id)}
							<section class="column">
								<h3>
									{#if section.label}<span class="lbl">{section.label}</span>{/if}
									{#if section.range}
										<a href={hrefFor(section.id)} data-from={section.span[0]} data-to={section.span[1]}>{section.title}</a>
									{:else}
										<span data-from={section.span[0]} data-to={section.span[1]}>{section.title}</span>
									{/if}
								</h3>
								<ul>
									{#each section.children as child (child.id)}
										<li>{@render entry(child)}</li>
									{/each}
								</ul>
							</section>
						{/each}
					</div>
				</div>
			</details>
		{/if}
	{/each}
</nav>

<style>
	.contents {
		display: flex;
		flex-direction: column;
		border-top: 1px solid var(--color-border);
	}

	/* ---- a Part's row: the strip, turned on its side ---- */
	.part {
		border-bottom: 1px solid var(--color-border);
		/* Clear the floating header when a legend on the strip scrolls here. */
		scroll-margin-top: 4.5rem;
	}
	/* Its border is the row's own, so it stays square under the hover's rounding. */
	.part.solo {
		border-radius: 0;
	}
	summary,
	.solo {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr) minmax(6rem, 14rem) 6.5rem 1.5rem;
		align-items: center;
		gap: 0.75rem;
		padding: 0.9rem 0.5rem;
		cursor: pointer;
		list-style: none;
		border-radius: var(--radius-md);
		transition: background var(--transition-fast);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover,
	.solo:hover {
		background: var(--color-bg-secondary);
	}
	summary:focus-visible,
	.solo:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: -2px;
	}
	/* The open Part's row stays in sight below the header while its contents scroll by. */
	.part[open] > summary {
		position: sticky;
		top: 4.5rem;
		z-index: 2;
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		box-shadow: 0 1px 0 var(--color-border);
	}
	.solo:not(:visited),
	.solo:visited {
		color: inherit;
		text-decoration: none;
	}
	.icon {
		display: inline-flex;
		justify-content: center;
		color: var(--tone);
	}
	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--tone);
	}
	.head {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.title {
		font-size: var(--text-lg);
		font-weight: 600;
		line-height: 1.25;
		color: var(--color-text-primary);
	}
	.lbl {
		font-size: var(--text-sm);
		color: var(--color-text-tertiary);
	}
	.range,
	.n {
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-tertiary);
		white-space: nowrap;
	}
	.range {
		text-align: right;
		font-size: var(--text-sm);
	}
	.chev {
		display: inline-flex;
		color: var(--color-text-tertiary);
		transition: rotate var(--transition-normal);
	}
	.part[open] .chev {
		rotate: 180deg;
	}

	/* Where the Part sits in 1–2865, and what is pointed at inside it. */
	.bar {
		position: relative;
		height: 0.5rem;
		border-radius: var(--radius-pill);
		background: var(--color-bg-tertiary);
		overflow: hidden;
	}
	.fill,
	.peek {
		position: absolute;
		top: 0;
		bottom: 0;
	}
	.fill {
		background: color-mix(in oklab, var(--tone) 55%, transparent);
	}
	.peek {
		min-width: 2px;
		background: var(--tone);
	}

	/* ---- inside an open Part ---- */
	.panel {
		padding: 0.5rem 0.5rem 2rem 3.25rem;
	}
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
		gap: 1.5rem 2.5rem;
	}
	h3 {
		display: flex;
		flex-direction: column;
		margin: 1rem 0 0.5rem;
		padding-bottom: 0.4rem;
		border-bottom: 2px solid color-mix(in oklab, var(--tone) 50%, transparent);
		font-size: var(--text-base);
		font-weight: 600;
		line-height: 1.3;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.group {
		margin-top: 0.75rem;
	}
	.group-head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		column-gap: 0.75rem;
		margin: 0 0 0.2rem;
		font-weight: 600;
		line-height: 1.3;
	}
	.group-head .lbl {
		grid-column: 1 / -1;
	}
	h3 .lbl,
	.group-head .lbl {
		font-weight: 400;
	}
	/* A group inside a group steps in, so depth reads without another size. */
	.group .group {
		padding-left: 0.85rem;
		border-left: 1px solid var(--color-border);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		column-gap: 0.75rem;
		padding: 0.3rem 0.4rem;
		margin-inline: -0.4rem;
		border-radius: var(--radius-sm);
		line-height: 1.35;
		transition: background var(--transition-fast);
	}
	.row .lbl {
		grid-column: 1 / -1;
		font-size: 0.75rem;
	}
	.row:hover,
	.row:focus-visible {
		background: color-mix(in oklab, var(--tone) 14%, transparent);
	}
	.row:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 0;
	}
	.intro {
		max-width: 24rem;
	}

	/* app.css colours every link with `a:not(:visited)`; match its shape to settle it. */
	.panel a:not(:visited),
	.panel a:visited {
		color: var(--color-text-primary);
		text-decoration: none;
	}
	h3 a:hover,
	.group-head a:hover {
		color: var(--color-primary);
	}

	@media (max-width: 560px) {
		summary,
		.solo {
			grid-template-columns: 1.75rem minmax(0, 1fr) 1.25rem;
			grid-template-areas: 'icon head chev' '. bar bar';
			row-gap: 0.4rem;
			padding: 0.8rem 0.25rem;
		}
		.icon {
			grid-area: icon;
		}
		.head {
			grid-area: head;
		}
		.chev {
			grid-area: chev;
		}
		.bar {
			grid-area: bar;
		}
		/* The span is on the bar's own scale; the number would only crowd the row. */
		.range {
			display: none;
		}
		.title {
			font-size: var(--text-base);
		}
		.panel {
			padding: 0.25rem 0.25rem 1.5rem 0.25rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		summary,
		.row {
			transition: none;
		}
	}
</style>
