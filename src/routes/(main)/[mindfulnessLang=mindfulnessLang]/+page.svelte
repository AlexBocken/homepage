<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const t = $derived(
		data.lang === 'en'
			? {
					title: 'Mindfulness',
					lede: 'Find a quiet spot, get comfortable and choose an exercise.',
					play: 'Play',
					pause: 'Pause',
					back: 'Back 15 seconds',
					forward: 'Forward 15 seconds',
					position: 'Position',
					remaining: 'left',
					resume: 'Continue at',
					recordings: 'Exercises',
					empty: 'No recordings yet. Alexander can add them on the server.'
				}
			: {
					title: 'Achtsamkeit',
					lede: 'Such dir einen ruhigen Platz, mach es dir bequem und wähle eine Übung.',
					play: 'Abspielen',
					pause: 'Pause',
					back: '15 Sekunden zurück',
					forward: '15 Sekunden vor',
					position: 'Position',
					remaining: 'übrig',
					resume: 'Weiter bei',
					recordings: 'Übungen',
					empty: 'Noch keine Aufnahmen. Alexander kann sie auf dem Server hinzufügen.'
				}
	);

	const POS_KEY = 'mindfulness:pos:';

	let audio = $state<HTMLAudioElement>();
	let currentId = $state<string | null>(null);
	let paused = $state(true);
	let currentTime = $state(0);
	let duration = $state(0);
	/** Lengths of every recording, filled in from their metadata. */
	let lengths = $state<Record<string, number>>({});
	/** Where each recording was left off, from localStorage. */
	let saved = $state<Record<string, number>>({});

	const current = $derived(data.tracks.find((tr) => tr.id === currentId) ?? data.tracks[0] ?? null);
	const total = $derived(duration || (current ? lengths[current.id] : 0) || 0);
	const progress = $derived(total > 0 ? Math.min(1, currentTime / total) : 0);

	// Ring geometry: one circle, its stroke drawn as far as the progress.
	const R = 46;
	const CIRC = 2 * Math.PI * R;

	function fmt(sec: number): string {
		if (!Number.isFinite(sec) || sec < 0) sec = 0;
		const s = Math.floor(sec);
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		const ss = String(s % 60).padStart(2, '0');
		return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
	}

	function readSaved(id: string): number {
		try {
			return Number(localStorage.getItem(POS_KEY + id)) || 0;
		} catch {
			return 0;
		}
	}

	function writeSaved(id: string, sec: number) {
		try {
			if (sec > 0) localStorage.setItem(POS_KEY + id, String(Math.floor(sec)));
			else localStorage.removeItem(POS_KEY + id);
		} catch {
			// Storage unavailable (private mode): resuming just doesn't happen.
		}
		saved[id] = sec > 0 ? Math.floor(sec) : 0;
	}

	/** A saved spot worth resuming: not the very start, not the last seconds. */
	function resumeAt(id: string): number {
		const pos = saved[id] ?? 0;
		const len = lengths[id] ?? Infinity;
		return pos > 10 && pos < len - 15 ? pos : 0;
	}

	async function select(id: string) {
		if (!audio) return;
		if (id === currentId) {
			toggle();
			return;
		}
		if (currentId) writeSaved(currentId, audio.currentTime);
		currentId = id;
		audio.src = `/api/mindfulness/${id}`;
		const start = resumeAt(id);
		if (start) {
			audio.addEventListener('loadedmetadata', () => audio && (audio.currentTime = start), { once: true });
		}
		try {
			await audio.play();
		} catch {
			// Autoplay refused; the play button still works.
		}
	}

	function toggle() {
		if (!audio || !current) return;
		if (!currentId) {
			select(current.id);
			return;
		}
		if (audio.paused) audio.play().catch(() => {});
		else audio.pause();
	}

	function skip(delta: number) {
		if (!audio || !currentId) return;
		audio.currentTime = Math.max(0, Math.min(total || Infinity, audio.currentTime + delta));
	}

	function seek(e: Event) {
		if (!audio || !currentId) return;
		audio.currentTime = Number((e.currentTarget as HTMLInputElement).value);
	}

	// Remember the spot every few seconds, and when pausing.
	let lastWrite = 0;
	function ontimeupdate() {
		if (!currentId || !audio) return;
		if (Math.abs(audio.currentTime - lastWrite) >= 5) {
			lastWrite = audio.currentTime;
			writeSaved(currentId, audio.currentTime);
		}
	}
	function onpause() {
		if (currentId && audio && !audio.ended) writeSaved(currentId, audio.currentTime);
	}
	function onended() {
		if (currentId) writeSaved(currentId, 0);
	}

	// Lock-screen and headphone controls.
	$effect(() => {
		if (!('mediaSession' in navigator) || !current || !currentId) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: current.title,
			artist: current.speaker ?? '',
			album: t.title,
			artwork: [{ src: '/favicon-192.png', sizes: '192x192', type: 'image/png' }]
		});
	});
	$effect(() => {
		if (!('mediaSession' in navigator)) return;
		navigator.mediaSession.playbackState = currentId ? (paused ? 'paused' : 'playing') : 'none';
	});

	onMount(() => {
		for (const tr of data.tracks) saved[tr.id] = readSaved(tr.id);

		if ('mediaSession' in navigator) {
			const ms = navigator.mediaSession;
			ms.setActionHandler('play', () => audio?.play());
			ms.setActionHandler('pause', () => audio?.pause());
			ms.setActionHandler('seekbackward', () => skip(-15));
			ms.setActionHandler('seekforward', () => skip(15));
		}

		// Read each recording's length from its metadata (a small range request).
		const probes = data.tracks.map((tr) => {
			const a = new Audio();
			a.preload = 'metadata';
			a.addEventListener(
				'loadedmetadata',
				() => {
					if (Number.isFinite(a.duration)) lengths[tr.id] = a.duration;
					a.removeAttribute('src');
					a.load();
				},
				{ once: true }
			);
			a.src = `/api/mindfulness/${tr.id}`;
			return a;
		});

		return () => {
			if (currentId && audio) writeSaved(currentId, audio.currentTime);
			for (const a of probes) {
				a.removeAttribute('src');
				a.load();
			}
		};
	});
</script>

<svelte:head>
	<title>{t.title} · Bocken</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mindfulness">
	<header>
		<h1>{t.title}</h1>
		<p class="lede">{t.lede}</p>
	</header>

	{#if current}
		<section class={['player', { playing: !paused }]} aria-label={current.title}>
			<div class="ring">
				<svg viewBox="0 0 100 100" aria-hidden="true">
					<circle class="track" cx="50" cy="50" r={R} />
					<circle
						class="fill"
						cx="50"
						cy="50"
						r={R}
						stroke-dasharray={CIRC}
						stroke-dashoffset={CIRC * (1 - progress)}
					/>
				</svg>
				<button class="play" onclick={toggle} aria-label={paused ? t.play : t.pause}>
					{#if paused}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
					{:else}
						<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" /></svg>
					{/if}
				</button>
			</div>

			<h2>{current.title}</h2>
			{#if current.speaker}<p class="speaker">{current.speaker}</p>{/if}

			<div class="scrub">
				<input
					type="range"
					min="0"
					max={total || 0}
					step="1"
					value={currentTime}
					oninput={seek}
					disabled={!currentId}
					aria-label={t.position}
					aria-valuetext={`${fmt(currentTime)} / ${fmt(total)}`}
					style:--p={`${progress * 100}%`}
				/>
				<div class="times">
					<span>{fmt(currentTime)}</span>
					<span>−{fmt(total - currentTime)} {t.remaining}</span>
				</div>
			</div>

			<div class="skips">
				<button onclick={() => skip(-15)} disabled={!currentId} aria-label={t.back}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z" /></svg>
					<span>15</span>
				</button>
				<button onclick={() => skip(15)} disabled={!currentId} aria-label={t.forward}>
					<span>15</span>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z" /></svg>
				</button>
			</div>
		</section>

		<section class="list">
			<h2 class="list-heading">{t.recordings}</h2>
			<ol>
				{#each data.tracks as tr (tr.id)}
					{@const active = tr.id === currentId}
					{@const resume = resumeAt(tr.id)}
					<li>
						<button
							class={['row', { active }]}
							aria-current={active ? 'true' : undefined}
							onclick={() => select(tr.id)}
						>
							<span class="num" aria-hidden="true">
								{#if active && !paused}
									<span class="bars"><i></i><i></i><i></i></span>
								{:else}
									{tr.id}
								{/if}
							</span>
							<span class="name">
								<span class="row-title">{tr.title}</span>
								{#if resume && !active}
									<span class="row-sub">{t.resume} {fmt(resume)}</span>
								{/if}
							</span>
							<span class="len">{lengths[tr.id] ? fmt(lengths[tr.id]) : ''}</span>
						</button>
					</li>
				{/each}
			</ol>
		</section>
	{:else}
		<p class="empty">{t.empty}</p>
	{/if}

	<audio
		bind:this={audio}
		bind:paused
		bind:currentTime
		bind:duration
		{ontimeupdate}
		{onpause}
		{onended}
		preload="none"
	></audio>
</main>

<style>
	.mindfulness {
		/* Sage in daylight, Nord frost at night: calm, and not the site's blue. */
		--mf-accent: light-dark(#4d7a70, #8fbcbb);
		--mf-accent-soft: light-dark(#e2ece9, #34444a);
		--mf-on-accent: light-dark(#ffffff, #2e3440);

		max-width: 34rem;
		margin-inline: auto;
		padding: 2rem 1rem 4rem;
		color: var(--color-text-primary);
	}

	header {
		text-align: center;
		margin-bottom: 2.5rem;
	}
	h1 {
		font-size: var(--text-3xl);
		font-weight: 300;
		letter-spacing: -0.02em;
		margin: 0;
	}
	.lede {
		margin: 0.75rem auto 0;
		max-width: 26rem;
		font-size: var(--text-lg);
		line-height: 1.55;
		color: var(--color-text-secondary);
	}

	/* ── Player ─────────────────────────────────────────── */
	.player {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	.ring {
		position: relative;
		width: min(17rem, 72vw);
		aspect-ratio: 1;
		margin-bottom: 1.75rem;
	}
	.playing .ring {
		animation: breathe 10s ease-in-out infinite;
	}
	/* Six breaths a minute: in for five seconds, out for five. */
	@keyframes breathe {
		0%,
		100% {
			scale: 1;
		}
		50% {
			scale: 1.04;
		}
	}
	.ring > svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		rotate: -90deg;
	}
	.ring circle {
		fill: none;
		stroke-width: 3;
	}
	.ring .track {
		stroke: var(--mf-accent-soft);
	}
	.ring .fill {
		stroke: var(--mf-accent);
		stroke-linecap: round;
		transition: stroke-dashoffset 0.4s linear;
	}

	.play {
		position: absolute;
		inset: 18%;
		border: none;
		border-radius: 50%;
		background: var(--mf-accent-soft);
		color: var(--mf-accent);
		display: grid;
		place-items: center;
		cursor: pointer;
		transition: background-color var(--transition-normal), color var(--transition-normal);
	}
	.playing .play,
	.play:hover {
		background: var(--mf-accent);
		color: var(--mf-on-accent);
	}
	.play svg {
		width: 38%;
		fill: currentColor;
	}
	.play:focus-visible,
	.skips button:focus-visible,
	.row:focus-visible {
		outline: 3px solid var(--mf-accent);
		outline-offset: 3px;
	}

	.player h2 {
		font-size: var(--text-xl);
		font-weight: 500;
		margin: 0;
	}
	.speaker {
		margin: 0.3rem 0 0;
		color: var(--color-text-secondary);
	}

	.scrub {
		width: 100%;
		margin-top: 1.75rem;
	}
	.scrub input {
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: 2.25rem;
		background: transparent;
		cursor: pointer;
		margin: 0;
	}
	.scrub input:disabled {
		cursor: default;
	}
	.scrub input::-webkit-slider-runnable-track {
		height: 6px;
		border-radius: 3px;
		background: linear-gradient(to right, var(--mf-accent) var(--p), var(--mf-accent-soft) var(--p));
	}
	.scrub input::-moz-range-track {
		height: 6px;
		border-radius: 3px;
		background: linear-gradient(to right, var(--mf-accent) var(--p), var(--mf-accent-soft) var(--p));
	}
	.scrub input::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 22px;
		height: 22px;
		margin-top: -8px;
		border-radius: 50%;
		background: var(--mf-accent);
		border: 3px solid var(--color-bg-primary);
	}
	.scrub input::-moz-range-thumb {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--mf-accent);
		border: 3px solid var(--color-bg-primary);
	}
	.scrub input:focus-visible {
		outline: 3px solid var(--mf-accent);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
	.times {
		display: flex;
		justify-content: space-between;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		font-variant-numeric: tabular-nums;
	}

	.skips {
		display: flex;
		gap: 3rem;
		margin-top: 1rem;
	}
	.skips button {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 3rem;
		padding: 0 0.9rem;
		border: none;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--color-text-primary);
		font: inherit;
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
		cursor: pointer;
		transition: background-color var(--transition-fast);
	}
	.skips button:hover:not(:disabled) {
		background: var(--color-bg-tertiary);
	}
	.skips button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.skips svg {
		width: 1.6rem;
		fill: currentColor;
	}

	/* ── List ───────────────────────────────────────────── */
	.list {
		margin-top: 3rem;
	}
	.list-heading {
		font-size: var(--text-base);
		font-weight: 600;
		color: var(--color-text-secondary);
		margin: 0 0 0.5rem 0.25rem;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--color-border);
	}
	li {
		border-bottom: 1px solid var(--color-border);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 1rem;
		width: 100%;
		min-height: 4.25rem;
		padding: 0.75rem 0.5rem;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color var(--transition-fast);
	}
	.row:hover {
		background: var(--color-bg-tertiary);
	}
	.row.active {
		background: var(--mf-accent-soft);
	}
	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		border: 1.5px solid var(--color-border);
		font-variant-numeric: tabular-nums;
		color: var(--color-text-secondary);
	}
	.active .num {
		border-color: var(--mf-accent);
		background: var(--mf-accent);
		color: var(--mf-on-accent);
	}
	.name {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.row-title {
		font-size: var(--text-lg);
	}
	.row-sub {
		font-size: var(--text-sm);
		color: var(--mf-accent);
	}
	.len {
		flex: none;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		font-variant-numeric: tabular-nums;
	}

	/* Three bars that rise and fall in place of the number while it plays. */
	.bars {
		display: flex;
		align-items: flex-end;
		gap: 2px;
		height: 0.9rem;
	}
	.bars i {
		width: 3px;
		height: 100%;
		background: currentColor;
		border-radius: 1px;
		transform-origin: bottom;
		animation: bar 1.4s ease-in-out infinite;
	}
	.bars i:nth-child(2) {
		animation-delay: -0.45s;
	}
	.bars i:nth-child(3) {
		animation-delay: -0.9s;
	}
	@keyframes bar {
		0%,
		100% {
			scale: 1 0.35;
		}
		50% {
			scale: 1 1;
		}
	}

	.empty {
		text-align: center;
		color: var(--color-text-secondary);
	}

	@media (prefers-reduced-motion: reduce) {
		.playing .ring,
		.bars i {
			animation: none;
		}
		.ring .fill {
			transition: none;
		}
	}

	@media (max-width: 410px) {
		h1 {
			font-size: var(--text-2xl);
		}
		.skips {
			gap: 1.5rem;
		}
	}
</style>
