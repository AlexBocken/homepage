<script>
	import { resolve } from '$app/paths';
	import { createDarkMode } from '#lib/js/darkMode.svelte.ts';
	import { page } from '$app/state';
	import { estimatedOneRepMax } from '#lib/fitness/strength.ts';

	import { detectFitnessLang, fitnessSlugs, m } from '#lib/js/fitnessI18n.ts';
	import { MUSCLE_GROUPS, muscleGroupsOf } from '#lib/data/muscleMap.ts';
	import ExerciseChips from '#lib/components/fitness/ExerciseChips.svelte';
	const lang = $derived(detectFitnessLang(page.url.pathname));
	const t = $derived(m[lang]);
	const s = $derived(fitnessSlugs(lang));
	import FitnessChart from '#lib/components/fitness/FitnessChart.svelte';
	import PillTabs from '#lib/components/PillTabs.svelte';
	import ExerciseThumbnail from '#lib/components/fitness/ExerciseThumbnail.svelte';
	import ExerciseMotion from '#lib/components/fitness/ExerciseMotion.svelte';
	import MuscleMap from '#lib/components/fitness/MuscleMap.svelte';
	import SessionSetsTable from '#lib/components/fitness/SessionSetsTable.svelte';
	import { formatSetDuration } from '#lib/fitness/segmentFormat.ts';
	import { timeDecayedTrend, TREND_TAU_DAYS_STRENGTH } from '#lib/fitness/trend.ts';

	let { data } = $props();

	const darkMode = createDarkMode();
	const dark = $derived(darkMode.dark);

	const primary = $derived(dark ? '#88C0D0' : '#5E81AC');

	let activeTab = $state('about');

	const exercise = $derived(data.exercise);
	const similar = $derived(data.similar ?? []);
	const history = $derived(data.history?.history ?? []);
	const stats = $derived(data.stats ?? {});
	const charts = $derived(stats.charts ?? {});
	const prs = $derived(stats.personalRecords ?? {});
	const records = $derived(stats.records ?? []);

	/** @type {Set<string>} */
	const knownMuscles = new Set(MUSCLE_GROUPS);

	/**
	 * The list of exercises with a filter set, in the form it writes itself.
	 * @param {import('#lib/fitness/exerciseCatalog.ts').CatalogQuery} filter
	 */
	function listHref(filter) {
		const p = new URLSearchParams();
		if (filter.type) p.set('type', filter.type);
		for (const eq of filter.equipment ?? []) p.append('eq', eq);
		for (const g of [...(filter.muscles ?? [])].sort()) p.append('muscle', g);
		return `${resolve('/fitness/[exercises=fitnessExercises]', { exercises: s.exercises })}?${p}`;
	}

	const hasMuscles = $derived(!!(exercise?.localSecondaryMuscles?.length || exercise?.localTarget));

	const tabs = $derived([
		{ value: 'about', label: t.about },
		{ value: 'history', label: t.history_tab },
		{ value: 'charts', label: t.charts },
		{ value: 'records', label: t.records }
	]);

	const est1rmChartData = $derived.by(() => {
		const points = charts.est1rmOverTime ?? [];
		return withTrend({
			labels: points.map((/** @type {any} */ p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
			datasets: [{ label: 'Est. 1RM (kg)', data: points.map((/** @type {any} */ p) => p.value), borderColor: primary }]
		}, primary, points.map((/** @type {any} */ p) => p.date));
	});

	const maxWeightChartData = $derived.by(() => {
		const points = charts.maxWeightOverTime ?? [];
		return withTrend({
			labels: points.map((/** @type {any} */ p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
			datasets: [{ label: 'Max Weight (kg)', data: points.map((/** @type {any} */ p) => p.value), borderColor: '#A3BE8C' }]
		}, '#A3BE8C', points.map((/** @type {any} */ p) => p.date));
	});

	const volumeChartData = $derived.by(() => {
		const points = charts.totalVolumeOverTime ?? [];
		return withTrend({
			labels: points.map((/** @type {any} */ p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
			datasets: [{ label: 'Total Volume (kg)', data: points.map((/** @type {any} */ p) => p.value), borderColor: '#EBCB8B' }]
		}, '#EBCB8B', points.map((/** @type {any} */ p) => p.date));
	});

	const distanceChartData = $derived.by(() => {
		const points = charts.distanceOverTime ?? [];
		return withTrend({
			labels: points.map((/** @type {any} */ p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
			datasets: [{ label: `${t.distance} (km)`, data: points.map((/** @type {any} */ p) => p.value), borderColor: primary }]
		}, primary, points.map((/** @type {any} */ p) => p.date));
	});

	// Stored in minutes, but a hold is a matter of seconds
	const isHold = $derived(!exercise?.metrics?.includes('distance') && !charts.distanceOverTime?.length);
	const durationChartData = $derived.by(() => {
		const points = charts.durationOverTime ?? [];
		return withTrend({
			labels: points.map((/** @type {any} */ p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
			datasets: [{ label: `${t.duration} (${isHold ? 's' : 'min'})`, data: points.map((/** @type {any} */ p) => isHold ? Math.round(p.value * 60) : p.value), borderColor: '#A3BE8C' }]
		}, '#A3BE8C', points.map((/** @type {any} */ p) => p.date));
	});

	// Date-aware, heavily-smoothed trend (same EMA as the weight/body-fat charts
	// but with a much longer memory): a plain line fit is misled by the uneven
	// spacing of ~1-2 sessions/week, and a short window barely smooths.
	/** @param {number[]} values @param {Array<string|Date>} dates */
	function trendWithBands(values, dates) {
		if (values.length < 3) return null;
		const r = (/** @type {number} */ v) => Math.round(v * 10) / 10;
		const { trend, upper, lower } = timeDecayedTrend(values, dates, TREND_TAU_DAYS_STRENGTH);
		return { trend: trend.map(r), upper: upper.map(r), lower: lower.map(r) };
	}

	/** @param {{ labels: string[], datasets: Array<any> }} chartData @param {string} trendColor @param {Array<string|Date>} dates */
	function withTrend(chartData, trendColor = primary, dates = []) {
		const values = chartData.datasets[0]?.data;
		if (!values || values.length < 3 || dates.length !== values.length) return chartData;
		const bands = trendWithBands(values, dates);
		if (!bands) return chartData;
		return {
			labels: chartData.labels,
			datasets: [
				{ label: '± 1σ', data: bands.upper, borderColor: 'transparent', backgroundColor: `${trendColor}26`, fill: '+1', pointRadius: 0, borderWidth: 0, tension: 0.3, order: 2 },
				{ label: '± 1σ (lower)', data: bands.lower, borderColor: 'transparent', backgroundColor: 'transparent', fill: false, pointRadius: 0, borderWidth: 0, tension: 0.3, order: 2 },
				{ label: 'Trend', data: bands.trend, borderColor: trendColor, pointRadius: 0, borderWidth: 2, tension: 0.3, order: 1 },
				{ ...chartData.datasets[0], borderWidth: 1, order: 0 }
			]
		};
	}

</script>

<svelte:head><title>{exercise?.localName ?? t.exercise_title} - Bocken</title></svelte:head>

{#snippet muscleMap()}
	<MuscleMap
		primaryGroups={[exercise?.target, ...(exercise?.alsoTargets ?? [])].filter(Boolean)}
		secondaryGroups={exercise?.secondaryMuscles ?? []}
		{lang}
		hrefFor={(muscles) => listHref({ muscles })}
	/>
{/snippet}

{#snippet muscleName(/** @type {string} */ name, /** @type {string} */ label)}
	{@const groups = muscleGroupsOf(name).filter((g) => knownMuscles.has(g))}
	{#if name === 'cardiovascular system'}
		<a href={listHref({ type: 'cardio' })}>{label}</a>
	{:else if groups.length}
		<a href={listHref({ muscles: groups })}>{label}</a>
	{:else}
		{label}
	{/if}
{/snippet}

{#snippet mapWithPills()}
	{@render muscleMap()}
	<div class="muscle-pills">
		{#if exercise?.localTarget}
			<span class="muscle-pill primary">{exercise.localTarget}</span>
		{/if}
		{#each exercise?.localAlsoTargets ?? [] as muscle, i (i)}
			<span class="muscle-pill primary">{muscle}</span>
		{/each}
		{#each exercise?.localSecondaryMuscles ?? [] as muscle, i (i)}
			<span class="muscle-pill secondary">{muscle}</span>
		{/each}
	</div>
{/snippet}

{#snippet overview()}
	{#if exercise?.overview}
		<p class="overview">{exercise.overview}</p>
	{/if}
{/snippet}

{#snippet instructions()}
	{#if exercise?.localInstructions?.length}
		<h3>{t.instructions}</h3>
		<ol class="instructions">
			{#each exercise.localInstructions as step, i (i)}
				<li>{step}</li>
			{/each}
		</ol>
	{/if}
{/snippet}

{#snippet similarExercises()}
	{#if similar.length > 0}
		<div class="similar-section">
			<h3>{t.similar_exercises}</h3>
			<div class="similar-grid">
				{#each similar as sim (sim.id)}
					<a class="similar-card" href={resolve('/fitness/[exercises=fitnessExercises]/[id]', { exercises: s.exercises, id: sim.id })}>
						{#if sim.thumbnail}
							<ExerciseThumbnail src={sim.thumbnail} icon={sim.icon} />
						{/if}
						<span class="similar-name">{sim.localName}</span>
					</a>
				{/each}
			</div>
		</div>
	{/if}
{/snippet}

<div class="exercise-detail" class:with-motion={data.motion}>
	<header class="title">
		{#if data.icon}
			<ExerciseThumbnail icon={data.icon} />
		{/if}
		<h1>{exercise?.localName ?? t.exercise_title}</h1>
	</header>

	<PillTabs options={tabs} bind:value={activeTab} label={exercise?.localName ?? t.exercise_title} />

	{#if data.motion}
		<!-- Outside the tabs: on wide screens the figure stays beside all of them. On narrow
		     ones it comes before the text, and only in the first tab. -->
		<div class="stage" class:about-only={activeTab !== 'about'}>
			{#key exercise?.id}
				<ExerciseMotion motion={data.motion} name={exercise?.localName} {lang} />
			{/key}
		</div>
		{#if activeTab === 'about'}
			<div class="intro">
				<!-- The key next to the muscle map names the target -->
				<ExerciseChips {exercise} {lang} icons hrefFor={listHref} />
				{@render overview()}
				{@render instructions()}
			</div>
		{/if}
	{/if}

	{#if activeTab === 'about' && data.motion}
		<div class="tab-content">
			{#if hasMuscles}
				<h3>{t.muscles}</h3>
				<div class="muscle-row">
					<div class="muscle-row-map">{@render muscleMap()}</div>
					<dl class="muscle-key">
						{#if exercise?.localTarget}
							<div class="primary">
								<dt>{t.primary_muscles}</dt>
								<dd>{@render muscleName(exercise.target, exercise.localTarget)}</dd>
								{#each exercise.localAlsoTargets ?? [] as muscle, i (i)}
									<dd>{@render muscleName(exercise.alsoTargets[i], muscle)}</dd>
								{/each}
							</div>
						{/if}
						{#if exercise?.localSecondaryMuscles?.length}
							<div class="secondary">
								<dt>{t.secondary_muscles}</dt>
								{#each exercise.localSecondaryMuscles as muscle, i (i)}
									<dd>{@render muscleName(exercise.secondaryMuscles[i], muscle)}</dd>
								{/each}
							</div>
						{/if}
					</dl>
				</div>
			{/if}
			{@render similarExercises()}
		</div>
	{:else if activeTab === 'about'}
		<div class="tab-content about-layout">
			<div class="about-main">
				<div class="tags-row">
					<ExerciseChips {exercise} {lang} showTarget={true} icons hrefFor={listHref} />
				</div>

				<!-- Muscle map (mobile only — shown inline) -->
				{#if hasMuscles}
					<div class="muscle-section-mobile">{@render mapWithPills()}</div>
				{/if}

				{@render overview()}
				{@render instructions()}
				{@render similarExercises()}
			</div>

			<!-- Muscle map sidebar (desktop only) -->
			{#if hasMuscles}
				<aside class="muscle-sidebar">{@render mapWithPills()}</aside>
			{/if}
		</div>
	{:else if activeTab === 'history'}
		<div class="tab-content">
			{#if history.length === 0}
				<p class="empty">{t.no_history_yet}</p>
			{:else}
				{#each history as entry (entry.sessionId)}
					<div class="history-session">
						<div class="history-header">
							<strong>{entry.sessionName || 'Workout'}</strong>
							<span class="history-date">{new Date(entry.date).toLocaleDateString()}</span>
						</div>
						<SessionSetsTable exerciseId={exercise.id} sets={entry.sets} {lang} />
					</div>
				{/each}
			{/if}
		</div>
	{:else if activeTab === 'charts'}
		<div class="tab-content charts-grid">
			{#if (charts.est1rmOverTime?.length ?? 0) > 0}
				<FitnessChart data={est1rmChartData} title={t.best_set_1rm} yUnit=" kg" />
				<FitnessChart data={maxWeightChartData} title={t.best_set_max} yUnit=" kg" />
				<FitnessChart data={volumeChartData} title={t.total_volume} yUnit=" kg" />
			{/if}
			{#if charts.distanceOverTime?.length}
				<FitnessChart data={distanceChartData} title={t.distance} yUnit=" km" />
			{/if}
			{#if charts.durationOverTime?.length}
				<FitnessChart data={durationChartData} title={t.duration} yUnit={isHold ? ' s' : ' min'} />
			{/if}
			{#if !charts.est1rmOverTime?.length && !charts.distanceOverTime?.length && !charts.durationOverTime?.length}
				<p class="empty">{t.not_enough_data}</p>
			{/if}
		</div>
	{:else if activeTab === 'records'}
		<div class="tab-content">
			<div class="records-summary">
				{#if prs.estimatedOneRepMax}
					<div class="record-card">
						<span class="record-label">{t.estimated_1rm}</span>
						<span class="record-value">{prs.estimatedOneRepMax} kg</span>
					</div>
				{/if}
				{#if prs.maxVolume}
					<div class="record-card">
						<span class="record-label">{t.max_volume}</span>
						<span class="record-value">{prs.maxVolume} kg</span>
					</div>
				{/if}
				{#if prs.maxWeight}
					<div class="record-card">
						<span class="record-label">{t.max_weight}</span>
						<span class="record-value">{prs.maxWeight} kg</span>
					</div>
				{/if}
				{#if prs.bestDistance}
					<div class="record-card">
						<span class="record-label">{t.longest_distance}</span>
						<span class="record-value">{prs.bestDistance} km</span>
					</div>
				{/if}
				{#if prs.bestDuration}
					<div class="record-card">
						<span class="record-label">{t.longest_duration}</span>
						<span class="record-value">{isHold ? formatSetDuration(prs.bestDuration) : `${prs.bestDuration} min`}</span>
					</div>
				{/if}
			</div>

			{#if records.length}
				<h3>{t.rep_records}</h3>
				<table class="records-table">
					<thead>
						<tr><th>{t.reps}</th><th>{t.best_performance}</th><th>{t.est_1rm}</th></tr>
					</thead>
					<tbody>
						{#each records as rec (rec.reps)}
							<tr>
								<td>{rec.reps}</td>
								<td>{rec.weight} kg{#if rec.rpe} <span class="rpe">@{rec.rpe} RPE</span>{/if}{#if rec.date} <span class="rec-date">({new Date(rec.date).toLocaleDateString()})</span>{/if}</td>
								<td>{rec.estimated1rm ?? estimatedOneRepMax(rec.weight, rec.reps)} kg</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	{/if}
</div>

<style>
	.exercise-detail {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.title {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 3rem;
	}
	h1 {
		margin: 0;
		font-size: 1.4rem;
		text-wrap: balance;
	}

	.tab-content {
		padding: 0.5rem 0;
	}

	/* Tags */
	.tags-row {
		margin-bottom: 0.5rem;
	}

	/* About layout — two-column on wide screens */
	.about-layout {
		display: flex;
		flex-direction: column;
	}
	.about-main {
		flex: 1;
		min-width: 0;
	}
	.muscle-sidebar {
		display: none;
	}
	.muscle-section-mobile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}

	@media (min-width: 600px) {
		.about-layout {
			flex-direction: row-reverse;
			gap: 1.5rem;
			align-items: flex-start;
		}
		.muscle-sidebar {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 0.5rem;
			position: sticky;
			top: 1rem;
			flex-shrink: 0;
			width: 180px;
		}
		.muscle-section-mobile {
			display: none;
		}
	}

	/* With an animation: text left, the figure right, whatever the tab */
	.intro {
		padding-top: 0.5rem;
	}
	.intro .overview {
		margin: 0.75rem 0 0;
	}
	.muscle-row {
		display: flex;
		align-items: center;
		gap: 1.25rem;
		margin: 0.5rem 0 1.5rem;
	}
	.muscle-row-map {
		/* The key keeps room for its longest word */
		flex: 0 1 20rem;
		min-width: 0;
		--figure-width: 10rem;
	}
	/* Adductors and neck are not on the figure */
	.muscle-row-map:not(:has(:global(.figure))) {
		display: none;
	}
	.muscle-key {
		flex: 1 0 6.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin: 0;
		font-size: 0.85rem;
	}
	.muscle-key dt {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		color: var(--color-text-secondary);
	}
	.muscle-key dt::before {
		content: '';
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 50%;
		background: var(--color-primary);
	}
	/* The shade MuscleMap gives the secondary muscles */
	.muscle-key .secondary dt::before {
		background: color-mix(in srgb, var(--color-primary) 40%, var(--color-bg-tertiary));
	}
	.muscle-key dd {
		margin: 0.1rem 0 0 1.2rem;
		font-weight: 600;
		text-transform: capitalize;
	}

	.muscle-key a {
		color: inherit;
		text-decoration: none;
	}
	.muscle-key a:hover,
	.muscle-key a:focus-visible {
		color: var(--color-primary);
		text-decoration: underline;
	}

	@media (max-width: 559px) {
		/* Beside the key the figures would be too small to tell the muscles apart */
		.muscle-row {
			flex-direction: column;
			gap: 1rem;
		}
		.muscle-row-map {
			flex: none;
			width: 100%;
			--figure-width: 9.25rem;
		}
		.muscle-key {
			flex: none;
			flex-direction: row;
			justify-content: center;
			gap: 2.5rem;
		}
	}
	@media (max-width: 899px) {
		.stage {
			/* The videos have air around the figure: let that reach to the edges of the screen. */
			margin: -0.5rem -0.75rem -1rem;
		}
		.stage.about-only {
			display: none;
		}
	}
	@media (min-width: 900px) {
		.with-motion {
			display: grid;
			/* Half the page for the figure, which is square, but never taller than the window */
			grid-template-columns: minmax(0, 1fr) minmax(0, min(54%, 100vh - 7rem));
			/* The figure is taller than the rows beside it: the last one takes up the rest. */
			grid-template-rows: auto auto auto 1fr;
			column-gap: 2.5rem;
			align-items: start;
		}
		.with-motion > * {
			grid-column: 1;
		}
		.with-motion > .title {
			margin-top: 1.25rem;
		}
		.with-motion h1 {
			font-size: 2rem;
		}
		.with-motion > .intro {
			grid-row: 3;
		}
		.with-motion > .tab-content {
			grid-row: 3 / -1;
		}
		.with-motion > .intro ~ .tab-content {
			grid-row: 4;
		}
		.with-motion > .stage {
			grid-column: 2;
			grid-row: 1 / -1;
			position: sticky;
			top: 5rem;
		}
		.with-motion .overview,
		.with-motion .instructions {
			max-width: 38rem;
			font-size: 1rem;
		}
	}

	/* Muscle pills */
	.muscle-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		justify-content: center;
	}
	.muscle-pill {
		padding: 0.2rem 0.55rem;
		border-radius: 16px;
		font-size: 0.7rem;
		font-weight: 600;
		text-transform: capitalize;
	}
	.muscle-pill.primary {
		background: rgba(94, 129, 172, 0.2);
		color: var(--lightblue);
	}
	.muscle-pill.secondary {
		background: transparent;
		border: 1px solid var(--color-border);
		color: var(--color-text-tertiary);
	}

	.overview {
		font-size: 0.85rem;
		line-height: 1.6;
		color: var(--color-text-secondary);
		margin: 0.25rem 0 0.5rem;
	}
	h3 {
		font-size: 1rem;
		margin: 0.75rem 0 0.4rem;
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.instructions {
		margin: 0;
		padding: 0;
		list-style: none;
		counter-reset: step;
		font-size: 0.95rem;
		line-height: 1.5;
	}
	.instructions li {
		counter-increment: step;
		display: grid;
		grid-template-columns: 1.7rem 1fr;
		gap: 0.7rem;
		padding-block: 0.4rem;
	}
	.instructions li::before {
		content: counter(step);
		display: grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		border-radius: 50%;
		background: color-mix(in srgb, var(--color-primary) 18%, transparent);
		color: var(--color-primary);
		font-size: 0.8rem;
		font-weight: 700;
	}

	/* Similar exercises */
	.similar-section {
		margin-top: 0.25rem;
	}
	.similar-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}
	.similar-card {
		--icon-size: 4.5rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		padding: 1rem 0.6rem 0.75rem;
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		text-align: center;
		text-decoration: none;
		color: inherit;
		transition: background var(--transition-fast), scale var(--transition-fast);
	}
	.similar-card :global(.icon) {
		margin-block: -0.25rem 0.1rem;
	}
	.similar-card:hover,
	.similar-card:focus-visible {
		background: var(--color-surface-hover);
		scale: 1.02;
	}
	.similar-name {
		margin-block: auto;
		font-size: 0.8rem;
		font-weight: 600;
		line-height: 1.25;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	@media (min-width: 560px) {
		.similar-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	/* History */
	.empty {
		text-align: center;
		color: var(--color-text-secondary);
		padding: 2rem 0;
	}
	.history-session {
		background: var(--color-surface);
		border-radius: 8px;
		box-shadow: var(--shadow-sm);
		padding: 0.75rem;
		margin-bottom: 0.6rem;
	}
	.history-header {
		display: flex;
		justify-content: space-between;
		margin-bottom: 0.5rem;
		font-size: 0.85rem;
	}
	.history-date {
		color: var(--color-text-secondary);
		font-size: 0.8rem;
	}
	.rpe {
		color: var(--orange);
		font-size: 0.75rem;
	}

	/* Charts */
	.charts-grid {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	/* Records */
	.records-summary {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 0.6rem;
		margin-bottom: 1rem;
	}
	.record-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 1rem;
		background: var(--color-surface);
		border-radius: 8px;
		box-shadow: var(--shadow-sm);
	}
	.record-label {
		font-size: 0.7rem;
		color: var(--color-text-secondary);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin-bottom: 0.25rem;
	}
	.record-value {
		font-size: 1.3rem;
		font-weight: 700;
		color: var(--color-primary);
	}
	.records-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}
	.records-table th {
		text-align: left;
		font-size: 0.7rem;
		color: var(--color-text-secondary);
		padding: 0.4rem 0.5rem;
		letter-spacing: 0.05em;
		border-bottom: 1px solid var(--color-border);
	}
	.records-table td {
		padding: 0.4rem 0.5rem;
		border-bottom: 1px solid var(--color-border);
	}
	.rec-date {
		color: var(--color-text-secondary);
		font-size: 0.75rem;
	}
</style>
