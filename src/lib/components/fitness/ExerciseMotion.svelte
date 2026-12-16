<script>
	import X from '@lucide/svelte/icons/x';
	import { createDarkMode } from '#lib/js/darkMode.svelte.ts';
	import { m } from '#lib/js/fitnessI18n.ts';

	/**
	 * The looping animation of an exercise. Where there is a 4K version, tapping it opens that as large as the screen
	 * allows, with a choice of speed; only then is it loaded. Tapping that one, or the small one where there is no
	 * 4K version, pauses and resumes. With reduced motion nothing starts by itself: picking a speed does.
	 * @type {{ motion: import('#lib/fitness/exerciseMotion.ts').ExerciseMotion, name?: string, lang?: 'en' | 'de' }}
	 */
	let { motion, name = '', lang = 'en' } = $props();

	const t = $derived(m[lang]);
	const theme = createDarkMode();
	const SPEEDS = [
		{ rate: 0.25, label: '¼×' },
		{ rate: 0.5, label: '½×' },
		{ rate: 1, label: '1×' }
	];

	/** @type {HTMLVideoElement | undefined} */
	let video = $state();
	let paused = $state(false);

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	/** @type {HTMLVideoElement | undefined} */
	let big = $state();
	let open = $state(false);
	let speed = $state(1);
	/** Where the small one was, to go on from there; and whether it ran. */
	let handover = { time: 0, running: false };

	const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** @param {import('#lib/fitness/exerciseMotion.ts').MotionFiles} files */
	const fileFor = (files) => ('transparent' in files ? files.transparent : theme.dark ? files.dark : files.light);

	// The <source>s follow the system's theme, which is all the server can offer.
	// The site's own theme switch needs the file swapped, without losing the place.
	$effect(() => {
		if (!video || !('light' in motion)) return;
		const wanted = new URL(fileFor(motion), location.href).href;
		if (video.currentSrc === wanted) return;
		const { currentTime } = video;
		// A new file would start by itself; not if it was stopped.
		video.autoplay = !(video.paused && video.readyState > 0);
		video.src = wanted;
		video.currentTime = currentTime;
	});

	$effect(() => {
		if (!video) return;
		if (reducedMotion()) video.pause();
		// Autoplay can be refused (iOS low power mode) before there is anyone to hear it.
		paused = video.paused;
	});

	$effect(() => {
		if (big) big.playbackRate = speed;
	});

	/** @param {HTMLVideoElement | undefined} v */
	function toggle(v) {
		if (!v) return;
		if (v.paused) v.play().catch(() => {});
		else v.pause();
	}

	/** @param {MouseEvent} e */
	function openLarge(e) {
		if (!dialog) return; // not hydrated yet: the link opens the file itself
		e.preventDefault();
		handover = { time: video?.currentTime ?? 0, running: !!video && !video.paused };
		video?.pause();
		open = true;
		dialog.showModal();
		// The real thing where there is one; an iPhone only has it for bare videos, and gets the dialog.
		dialog.requestFullscreen?.().catch(() => {});
	}

	function closeLarge() {
		if (document.fullscreenElement === dialog) document.exitFullscreen().catch(() => {});
		if (dialog?.open) dialog.close();
	}

	function onClosed() {
		open = false;
		if (handover.running) video?.play().catch(() => {});
	}

	function onLoaded() {
		if (!big) return;
		big.currentTime = handover.time;
		big.playbackRate = speed;
		if (reducedMotion()) big.pause();
	}

	// Esc first leaves the browser's full screen; the view goes with it.
	$effect(() => {
		const left = () => {
			if (!document.fullscreenElement && dialog?.open) dialog.close();
		};
		document.addEventListener('fullscreenchange', left);
		return () => document.removeEventListener('fullscreenchange', left);
	});
</script>

{#snippet loop()}
	<video
		bind:this={video}
		onplay={() => (paused = false)}
		onpause={() => (paused = true)}
		autoplay
		loop
		muted
		playsinline
		disablepictureinpicture
		width="1080"
		height="1080"
	>
		{#if 'transparent' in motion}
			<source src={motion.transparent} type="video/webm" />
		{:else}
			<source src={motion.dark} type="video/mp4" media="(prefers-color-scheme: dark)" />
			<source src={motion.light} type="video/mp4" />
		{/if}
	</video>
{/snippet}

{#if motion.large}
	<!-- A link to the 4K file, so that it opens even before the page's script runs -->
	<a class="motion" href={fileFor(motion.large)} onclick={openLarge} aria-label="{name}: {t.animation_full_screen}">
		{@render loop()}
	</a>
{:else}
	<button class="motion" type="button" onclick={() => toggle(video)} aria-label="{name}: {paused ? t.play_animation : t.pause_animation}">
		{@render loop()}
	</button>
{/if}

{#if motion.large}
	<dialog bind:this={dialog} class="large-view" aria-label="{name}: {t.animation_large}" onclose={onClosed}>
		{#if open}
			<video
				bind:this={big}
				src={fileFor(motion.large)}
				onloadedmetadata={onLoaded}
				onclick={() => toggle(big)}
				autoplay
				loop
				muted
				playsinline
				disablepictureinpicture
				width="2160"
				height="2160"
			></video>
		{/if}
		<div class="controls">
			<div class="speeds" role="group" aria-label={t.animation_speed}>
				{#each SPEEDS as option (option.rate)}
					<button
						type="button"
						class="speed"
						class:active={speed === option.rate}
						aria-pressed={speed === option.rate}
						title={option.rate === 1 ? t.animation_speed_normal : undefined}
						onclick={() => {
							speed = option.rate;
							big?.play().catch(() => {});
						}}
					>
						{option.label}
					</button>
				{/each}
			</div>
			<button type="button" class="control" onclick={closeLarge} aria-label={t.animation_close}>
				<X size={18} />
			</button>
		</div>
	</dialog>
{/if}

<style>
	.motion {
		position: relative;
		display: block;
		width: 100%;
		max-width: 34rem;
		margin: 0 auto;
		padding: 0;
		border: none;
		border-radius: var(--radius-card);
		background: none;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	@media (min-width: 900px) {
		.motion {
			max-width: none;
		}
	}
	a.motion {
		cursor: zoom-in;
	}
	.motion:focus-visible,
	.large-view button:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	video {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	.large-view {
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: none;
		background: var(--color-bg-primary);
		color: var(--color-text-primary);
		overflow: hidden;
	}
	.large-view[open] {
		display: grid;
		grid-template-rows: 1fr auto;
		place-items: center;
	}
	.large-view::backdrop {
		background: var(--color-bg-primary);
	}
	.large-view video {
		width: min(100vw, 100dvh - 5rem);
		height: auto;
		cursor: pointer;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1rem;
		padding: 0.35rem;
		border-radius: var(--radius-pill);
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		border: 1px solid var(--glass-border);
		box-shadow: 0 4px 24px var(--glass-shadow);
	}
	.control,
	.speed {
		display: grid;
		place-items: center;
		min-width: 2.5rem;
		height: 2.5rem;
		padding: 0 0.6rem;
		border: none;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--color-text-primary);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
		transition: background var(--transition-fast);
	}
	.control:hover,
	.speed:hover {
		background: var(--color-bg-elevated);
	}
	.speeds {
		display: flex;
		gap: 0.15rem;
		padding-right: 0.25rem;
		border-right: 1px solid var(--color-border);
	}
	.speed.active {
		background: var(--color-primary);
		color: var(--color-text-on-primary);
	}
</style>
