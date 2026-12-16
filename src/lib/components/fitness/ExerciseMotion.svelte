<script>
	import Play from '@lucide/svelte/icons/play';
	import { createDarkMode } from '#lib/js/darkMode.svelte.ts';
	import { m } from '#lib/js/fitnessI18n.ts';

	/**
	 * The looping animation of an exercise. Tapping it pauses and resumes.
	 * @type {{ motion: import('#lib/fitness/exerciseMotion.ts').ExerciseMotion, name?: string, lang?: 'en' | 'de' }}
	 */
	let { motion, name = '', lang = 'en' } = $props();

	const t = $derived(m[lang]);
	const theme = createDarkMode();

	/** @type {HTMLVideoElement | undefined} */
	let video = $state();
	let paused = $state(false);

	// The <source>s follow the system's theme, which is all the server can offer.
	// The site's own theme switch needs the file swapped, without losing the place.
	$effect(() => {
		if (!video || !('light' in motion)) return;
		const wanted = new URL(theme.dark ? motion.dark : motion.light, location.href).href;
		if (video.currentSrc === wanted) return;
		const { currentTime } = video;
		// A new file would start by itself; not if it was stopped.
		video.autoplay = !(video.paused && video.readyState > 0);
		video.src = wanted;
		video.currentTime = currentTime;
	});

	$effect(() => {
		if (!video) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) video.pause();
		// Autoplay can be refused (iOS low power mode) before there is anyone to hear it.
		paused = video.paused;
	});

	function toggle() {
		if (!video) return;
		if (video.paused) video.play().catch(() => (paused = true));
		else video.pause();
	}
</script>

<button class="motion" type="button" onclick={toggle} aria-label="{name}: {paused ? t.play_animation : t.pause_animation}">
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
	{#if paused}
		<span class="play" aria-hidden="true"><Play size={22} /></span>
	{/if}
</button>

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
	.motion:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	video {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	.play {
		position: absolute;
		right: 0.75rem;
		bottom: 0.75rem;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius-pill);
		background: var(--color-primary);
		color: var(--color-text-on-primary);
		box-shadow: var(--shadow-sm);
	}
</style>
