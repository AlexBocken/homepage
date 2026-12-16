<script>
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getExerciseById } from '#lib/data/exercises.ts';
	import { formatDurationMin, formatPaceKm } from '#lib/fitness/segmentFormat.ts';
	import { bestSetLabel } from '#lib/fitness/setSummary.ts';
	import { sessionParam } from '#lib/fitness/prettyUrl.ts';
	import Clock from '@lucide/svelte/icons/clock';
	import Weight from '@lucide/svelte/icons/weight';
	import Trophy from '@lucide/svelte/icons/trophy';
	import Route from '@lucide/svelte/icons/route';
	import Gauge from '@lucide/svelte/icons/gauge';
	import Flame from '@lucide/svelte/icons/flame';
	import CloudOff from '@lucide/svelte/icons/cloud-off';
	import { detectFitnessLang, fitnessSlugs, m } from '#lib/js/fitnessI18n.ts';
	import { prCount } from '#lib/fitness/prCount.ts';
	import { revealOnLoad } from '#lib/js/imgReveal.ts';

	const lang = $derived(detectFitnessLang(page.url.pathname));
	const sl = $derived(fitnessSlugs(lang));
	const t = $derived(m[lang]);

	/**
	 * @type {{
	 *   session: {
	 *     _id: string,
	 *     name: string,
	 *     startTime: string,
	 *     updatedAt?: string,
	 *     duration?: number,
	 *     totalVolume?: number,
	 *     totalDistance?: number,
	 *     prs?: Array<any>,
	 *     bestEffortPrs?: Array<any>,
	 *     segmentPrs?: Array<any>,
	 *     kcalEstimate?: { kcal: number, lower: number, upper: number, methods: string[] },
	 *     exercises: Array<{
	 *       exerciseId: string,
	 *       totalDistance?: number,
	 *       gpsPreview?: number[][],
	 *       sets: Array<{ reps?: number, weight?: number, rpe?: number, distance?: number, duration?: number }>
	 *     }>
	 *   },
	 *   unsynced?: boolean,
	 *   eager?: boolean
	 * }}
	 */
	// `eager`: the cards that are on screen at first paint skip lazy scheduling,
	// otherwise the top of the list is exactly where the map pops in latest.
	let { session, unsynced = false, eager = false } = $props();

	// Prefer the server-rendered map screenshot; fall back to the SVG outline
	// if it fails (unsynced local run, render failure, or offline).
	let mapImgFailed = $state(false);

	/** @param {string} dateStr */
	function formatDate(dateStr) {
		const d = new Date(dateStr);
		return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
	}

	/** @param {string} dateStr */
	function formatTime(dateStr) {
		const d = new Date(dateStr);
		return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
	}


	/** Find first GPS preview from cardio exercises */
	const gpsPreview = $derived.by(() => {
		for (const ex of session.exercises) {
			if (ex.gpsPreview && ex.gpsPreview.length >= 2) return ex.gpsPreview;
		}
		return null;
	});

	/** Build SVG polyline with cosine-corrected coordinates */
	const svgData = $derived.by(() => {
		if (!gpsPreview) return null;
		const lats = gpsPreview.map(p => p[0]);
		const lngs = gpsPreview.map(p => p[1]);
		const minLat = Math.min(...lats), maxLat = Math.max(...lats);
		const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
		const cosLat = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
		const geoW = (maxLng - minLng) * cosLat || 0.001;
		const geoH = maxLat - minLat || 0.001;
		const pad = Math.max(geoW, geoH) * 0.1;
		const vbW = geoW + pad * 2;
		const vbH = geoH + pad * 2;
		const points = gpsPreview.map(p => {
			const x = (p[1] - minLng) * cosLat + pad;
			const y = (maxLat - p[0]) + pad;
			return `${x},${y}`;
		}).join(' ');
		return { points, viewBox: `0 0 ${vbW} ${vbH}` };
	});

	/** Use server-computed kcal estimate (stored at save/recalculate time) */
	const kcalResult = $derived(session.kcalEstimate ?? null);

	/** Check if this session has any cardio exercise with GPS data */
	const hasGpsCardio = $derived(session.exercises.some(ex => {
		const exercise = getExerciseById(ex.exerciseId, lang);
		return exercise?.bodyPart === 'cardio' && ex.totalDistance;
	}));

	/** Get cardio summary: total distance and average pace */
	const cardioSummary = $derived.by(() => {
		let dist = 0;
		let dur = 0;
		for (const ex of session.exercises) {
			const exercise = getExerciseById(ex.exerciseId, lang);
			if (exercise?.bodyPart !== 'cardio') continue;
			if (ex.totalDistance) {
				dist += ex.totalDistance;
			}
			for (const s of ex.sets) {
				if (s.distance) dist += 0; // already counted via totalDistance
				if (s.duration) dur += s.duration;
			}
		}
		// Use session-level totalDistance if available
		if (session.totalDistance) dist = session.totalDistance;
		const pace = dist > 0 && dur > 0 ? dur / dist : 0;
		return { distance: dist, duration: dur, pace };
	});
</script>

{#snippet cardBody()}
	<div class="card-top">
		<h3 class="session-name">
			{session.name}
			{#if unsynced}
				<span class="unsynced-badge" title={t.unsynced_label}>
					<CloudOff size={12} strokeWidth={2} />
					{t.unsynced_label}
				</span>
			{/if}
		</h3>
		<span class="session-date">{formatDate(session.startTime)} &middot; {formatTime(session.startTime)}</span>
	</div>

	{#if gpsPreview}
		{@const showRaster = !unsynced && !mapImgFailed}
		<div class="map-preview" class:raster={showRaster}>
			<!-- The preview track is already on the card, so the placeholder under the
			     raster can show the route itself — faint while the map is still
			     loading, full strength when it is the only thing we have. -->
			{#if svgData}
				<svg
					class="map-ghost"
					class:solo={!showRaster}
					viewBox={svgData.viewBox}
					preserveAspectRatio="xMidYMid meet"
					aria-hidden="true"
				>
					<polyline
						points={svgData.points}
						fill="none"
						stroke="var(--map-route)"
						stroke-width="2.5"
						stroke-linejoin="round"
						stroke-linecap="round"
						vector-effect="non-scaling-stroke"
					/>
				</svg>
			{/if}
			{#if showRaster}
				<img
					class="map-img"
					src={`/api/fitness/sessions/${session._id}/map.webp${session.updatedAt ? `?v=${new Date(session.updatedAt).getTime()}` : ''}`}
					alt={t.route_map ?? 'Route map'}
					loading={eager ? 'eager' : 'lazy'}
					fetchpriority={eager ? 'high' : 'auto'}
					decoding="async"
					use:revealOnLoad
					onerror={() => { mapImgFailed = true; }}
				/>
			{/if}
		</div>
	{/if}

	<div class="exercise-list">
		{#each session.exercises as ex, exIdx (ex.exerciseId + '-' + exIdx)}
			{@const exercise = getExerciseById(ex.exerciseId, lang)}
			{@const label = bestSetLabel(ex.sets, ex.exerciseId, lang)}
			<div class="exercise-row">
				<span class="ex-sets">{ex.sets.length} &times; {exercise?.localName ?? ex.exerciseId}</span>
				{#if label}
					<span class="ex-best">{label}</span>
				{/if}
			</div>
		{/each}
	</div>

	<div class="card-footer">
		{#if session.duration}
			<span class="stat"><Clock size={14} /> {formatDurationMin(session.duration)}</span>
		{/if}
		{#if hasGpsCardio && cardioSummary.distance > 0}
			<span class="stat accent"><Route size={14} /> {cardioSummary.distance.toFixed(1)} km</span>
			{#if cardioSummary.pace > 0}
				<span class="stat accent"><Gauge size={14} /> {formatPaceKm(cardioSummary.pace)}</span>
			{/if}
		{:else if session.totalVolume}
			<span class="stat"><Weight size={14} /> {session.totalVolume >= 1000 ? `${(session.totalVolume / 1000).toFixed(1)}t` : `${Math.round(session.totalVolume).toLocaleString()} kg`}</span>
		{/if}
		{#if kcalResult}
			<span class="stat kcal"><Flame size={14} /> {kcalResult.kcal} &plusmn; {kcalResult.kcal - kcalResult.lower} kcal</span>
		{/if}
		{#if prCount(session) > 0}
			{@const nPr = prCount(session)}
			<span class="stat pr"><Trophy size={14} /> {nPr} PR{nPr > 1 ? 's' : ''}</span>
		{/if}
	</div>
{/snippet}

<a
	href={resolve('/fitness/[history=fitnessHistory]/[id]', { history: sl.history, id: sessionParam(session, lang) })}
	class="session-card"
	class:unsynced
>{@render cardBody()}</a>

<style>
	.session-card {
		display: block;
		text-decoration: none;
		color: inherit;
		background: var(--color-surface);
		border: none;
		border-radius: 8px;
		box-shadow: var(--shadow-sm);
		padding: 1rem;
		transition: transform 150ms ease, box-shadow 150ms ease;
	}
	.session-card:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-md);
	}
	.session-card:active {
		transform: translateY(0);
	}
	.session-card.unsynced {
		border-left: 3px solid var(--orange, var(--orange));
	}
	.unsynced-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		margin-left: 0.5rem;
		padding: 0.1rem 0.45rem;
		font-size: 0.65rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--orange, var(--orange));
		background: color-mix(in srgb, var(--orange, var(--orange)) 12%, transparent);
		border-radius: 100px;
		vertical-align: middle;
	}
	.card-top {
		margin-bottom: 0.6rem;
	}
	.session-name {
		font-size: 0.95rem;
		font-weight: 700;
		margin: 0;
	}
	.session-date {
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.map-preview {
		position: relative;
		height: 150px;
		margin-bottom: 0.5rem;
		background: color-mix(in srgb, var(--color-primary) 6%, transparent);
		border-radius: 6px;
		overflow: hidden;
	}
	/* Map-toned only where a real map is coming, so the SVG-only fallback keeps
	   its light tint instead of sitting on a slab of tile colour. */
	.map-preview.raster {
		background: var(--map-tone);
	}
	/* Cards get wider on larger screens — give the map more room to breathe. */
	@media (min-width: 560px) {
		.map-preview { height: 190px; }
	}
	@media (min-width: 900px) {
		.map-preview { height: 230px; }
	}
	.map-ghost {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0.35;
	}
	.map-ghost.solo {
		opacity: 1;
	}
	.map-img {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.exercise-list {
		font-size: 0.8rem;
		margin-bottom: 0.6rem;
	}
	.exercise-row {
		display: flex;
		justify-content: space-between;
		padding: 0.15rem 0;
	}
	.ex-sets {
		color: var(--color-text-secondary);
	}
	.ex-best {
		font-weight: 600;
		font-size: 0.78rem;
	}
	.card-footer {
		display: flex;
		gap: 1rem;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
		border-top: 1px solid var(--color-border);
		padding-top: 0.5rem;
		flex-wrap: wrap;
	}
	.stat {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.stat.accent {
		color: var(--color-primary);
		font-weight: 700;
	}
	.stat.kcal {
		color: var(--orange);
	}
	.stat.pr {
		color: var(--color-amber-text);
	}
</style>
