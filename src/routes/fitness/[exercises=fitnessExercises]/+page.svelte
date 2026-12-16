<script module>
	/**
	 * The list as it was left, so that coming back to it shows it at once instead of
	 * all exercises first. Only ever set in the browser.
	 * @type {{ key: string, list: import('#lib/fitness/exerciseCatalog.ts').ExerciseSummary[] } | null}
	 */
	let left = null;
</script>

<script>
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { afterNavigate, goto } from '$app/navigation';
	import { recallFilters, rememberFilters } from '#lib/js/filterMemory.ts';
	import { createRouterReady } from '#lib/js/routerReady.svelte.ts';
	import { page } from '$app/state';
	import { toggledParams, withParams } from '#lib/js/queryToggle.ts';
	import Search from '@lucide/svelte/icons/search';
	import BicepsFlexed from '@lucide/svelte/icons/biceps-flexed';
	import Layers from '@lucide/svelte/icons/layers';
	import { catalogParams, fetchCatalog } from '#lib/fitness/exerciseCatalog.ts';
	import { translateTerm } from '#lib/data/exerciseLookup.ts';
	import { detectFitnessLang, fitnessSlugs, m } from '#lib/js/fitnessI18n.ts';
	import { MUSCLE_GROUPS, MUSCLE_GROUP_DE } from '#lib/data/muscleMap.ts';
	import MuscleFilter from '#lib/components/fitness/MuscleFilter.svelte';
	import StretchIcon from '#lib/components/fitness/StretchIcon.svelte';
	import ExerciseThumbnail from '#lib/components/fitness/ExerciseThumbnail.svelte';
	import EquipmentIcon from '#lib/components/fitness/EquipmentIcon.svelte';
	import ExerciseChips from '#lib/components/fitness/ExerciseChips.svelte';
	import ActivityIcon from '#lib/components/fitness/ActivityIcon.svelte';

	const lang = $derived(detectFitnessLang(page.url.pathname));
	const t = $derived(m[lang]);
	const isEn = $derived(lang === 'en');
	const sl = $derived(fitnessSlugs(lang));

	let { data } = $props();

	/**
	 * The filters live in the URL, and are read from it here rather than in an effect:
	 * effects do not run on the server, so a filtered list has to be built while the
	 * page is rendered or a reader with no script gets the unfiltered one. Everything
	 * below writes back to the address bar, which also makes a search shareable and
	 * the back button work through it.
	 */
	const TYPES = ['all', 'non-stretch', 'cardio', 'stretch'];
	const initial = page.url.searchParams;
	const initialType = initial.get('type');

	let query = $state(initial.get('q') ?? '');
	/** @type {string[]} */
	let equipmentFilters = $state(initial.getAll('eq'));
	/** @type {string[]} */
	let muscleGroups = $state(initial.getAll('muscle'));
	/** @type {'all' | 'stretch' | 'non-stretch' | 'cardio'} */
	let typeFilter = $state(
		/** @type {any} */ (initialType && TYPES.includes(initialType) ? initialType : 'all')
	);

	/** The four exercise kinds, as tabs. Cardio draws its own icon component, hence
	 *  the null: everything else takes the same lucide shape. */
	const TYPE_TABS = $derived([
		{ value: 'all', label: t.type_any, icon: Layers },
		{ value: 'non-stretch', label: t.type_weights, icon: BicepsFlexed },
		{ value: 'cardio', label: t.type_cardio, icon: null },
		{ value: 'stretch', label: t.type_stretches, icon: StretchIcon },
	]);

	/** The filters as they stand, in the order they are written. */
	function currentParams() {
		const p = new URLSearchParams();
		if (query.trim()) p.set('q', query.trim());
		if (typeFilter !== 'all') p.set('type', typeFilter);
		for (const eq of [...equipmentFilters].sort()) p.append('eq', eq);
		for (const g of [...muscleGroups].sort()) p.append('muscle', g);
		return p;
	}

	/** Where a filter leads with no script to intercept its click: the same search
	 *  with that one flipped. With script every one of them calls preventDefault. */
	function filterHref(/** @type {string} */ key, /** @type {string} */ value, repeated = false) {
		return withParams(page.url.pathname, toggledParams(currentParams(), key, value, repeated));
	}

	/**
	 * Where a muscle on the figure leads. A region covers several groups (the front
	 * shoulder is two deltoid heads), and the figure toggles them together, so the
	 * link turns all of them off when they are all on and all of them on otherwise —
	 * the same rule `toggleRegion` follows.
	 * @param {string[]} groups
	 */
	function muscleRegionHref(groups) {
		const p = currentParams();
		const allOn = groups.every((g) => muscleGroups.includes(g));
		const next = allOn
			? muscleGroups.filter((g) => !groups.includes(g))
			: [...new Set([...muscleGroups, ...groups])];
		p.delete('muscle');
		for (const g of next.sort()) p.append('muscle', g);
		return withParams(page.url.pathname, p);
	}

	/** @param {URLSearchParams} params */
	function clearedHref(params) {
		return withParams(page.url.pathname, params);
	}

	// Keep the address bar in step with a shallow, replacing `goto`: toggling four
	// muscles should not leave four back-button stops, nor rerun the load. Waits for
	// the router, which shallow routing needs.
	const router = createRouterReady();

	/**
	 * Back to the list without filters in its address: take up the ones it was left
	 * with. By a link that is what `filterMemory` is for. The back button needs it too:
	 * for an address written by a shallow `goto`, SvelteKit starts the page with the one
	 * from before it, and the effect below would then clear the address bar as well.
	 */
	const MEMORY = 'fitness:exercises';
	let restored = $state(false);
	$effect(() => {
		if (restored) return;
		untrack(() => {
			if (page.url.search) return;
			const remembered = window.location.search || recallFilters(MEMORY);
			if (!remembered) return;
			const p = new URLSearchParams(remembered);
			const type = p.get('type');
			query = p.get('q') ?? '';
			typeFilter = /** @type {any} */ (type && TYPES.includes(type) ? type : 'all');
			equipmentFilters = p.getAll('eq');
			muscleGroups = p.getAll('muscle');
		});
		restored = true;
	});

	// A link to this page from itself drops them from the address as well.
	let navigations = $state(0);
	afterNavigate(() => {
		navigations += 1;
	});
	$effect(() => {
		if (!restored || !router.ready || !navigations) return;
		const next = currentParams().toString();
		rememberFilters(MEMORY, next);
		// Compare with the address bar, not `page.url`: a shallow `goto` settles
		// asynchronously, and `page.url` lagging behind it re-fired this effect in
		// a loop.
		const url = new URL(window.location.href);
		if (next === url.searchParams.toString()) return;
		url.search = next;
		goto(url, { shallow: true, replace: true, state: untrack(() => page.state) });
	});

	const filterOptions = $derived(data.filterOptions);

	/** All selectable muscle/body-part options (anatomical order) */
	const allMuscleOptions = [...MUSCLE_GROUPS];

	/** Muscle list with selected groups hoisted to the front, preserving anatomical order within each partition */
	const orderedMuscleOptions = $derived.by(() => {
		const selected = allMuscleOptions.filter(g => muscleGroups.includes(g));
		const rest = allMuscleOptions.filter(g => !muscleGroups.includes(g));
		return [...selected, ...rest];
	});

	/**
	 * Display label for a muscle group
	 * @param {string} group
	 */
	function muscleLabel(group) {
		const raw = isEn ? group : (MUSCLE_GROUP_DE[group] ?? group);
		return raw.charAt(0).toUpperCase() + raw.slice(1);
	}

	/** @param {string} group */
	function addMuscle(group) {
		if (group && !muscleGroups.includes(group)) {
			muscleGroups = [...muscleGroups, group];
		}
	}

	/** @param {string} group */
	function removeMuscle(group) {
		muscleGroups = muscleGroups.filter(g => g !== group);
	}

	/** @param {string} eq */
	function addEquipment(eq) {
		if (eq && !equipmentFilters.includes(eq)) {
			equipmentFilters = [...equipmentFilters, eq];
		}
	}

	/** @param {string} eq */
	function removeEquipment(eq) {
		equipmentFilters = equipmentFilters.filter(e => e !== eq);
	}

	/** @param {string} eq */
	function equipmentLabel(eq) {
		const raw = translateTerm(eq, lang);
		return raw.charAt(0).toUpperCase() + raw.slice(1);
	}

	/** @param {string} eq */
	function toggleEquipment(eq) {
		if (equipmentFilters.includes(eq)) removeEquipment(eq);
		else addEquipment(eq);
	}

	/** @param {string} group */
	function toggleMuscle(group) {
		if (muscleGroups.includes(group)) removeMuscle(group);
		else addMuscle(group);
	}

	// The catalogue itself stays on the server. The server load rendered the
	// list for the URL as it was; every later change refetches it from
	// /api/fitness/exercises/catalog — debounced while typing, the previous
	// request cancelled, and skipped when the encoded query has not changed
	// (which is also how the first client run avoids repeating the server's).
	const catalogQuery = $derived({
		q: query,
		type: typeFilter,
		equipment: equipmentFilters.length ? [...equipmentFilters] : undefined,
		muscles: muscleGroups.length ? [...muscleGroups] : undefined
	});
	/** @type {import('#lib/fitness/exerciseCatalog.ts').ExerciseSummary[]} */
	let filtered = $state(untrack(() => data.results));
	let lastFetched = untrack(() => data.resultsFor);

	/** @param {string} key @param {import('#lib/fitness/exerciseCatalog.ts').ExerciseSummary[]} list */
	function show(key, list) {
		filtered = list;
		lastFetched = key;
		left = { key, list };
	}

	// A real navigation (language switch, a link into this page) reruns the
	// server load; take its list instead of refetching it, if it is for the
	// filters as they stand.
	$effect(() => {
		const { results, resultsFor } = data;
		untrack(() => {
			if (resultsFor === catalogParams(catalogQuery, lang).toString()) show(resultsFor, results);
		});
	});
	$effect(() => {
		const encoded = catalogParams(catalogQuery, lang).toString();
		if (!restored || encoded === lastFetched) return;
		if (left?.key === encoded) {
			show(encoded, left.list);
			return;
		}
		const request = catalogQuery;
		const currentLang = lang;
		const ctl = new AbortController();
		const timer = setTimeout(() => {
			fetchCatalog(request, currentLang, fetch, ctl.signal)
				.then((list) => show(encoded, list))
				.catch((err) => {
					if (err?.name !== 'AbortError') console.warn('[exercises] catalog:', err);
				});
		}, 150);
		return () => {
			clearTimeout(timer);
			ctl.abort();
		};
	});
</script>

<svelte:head><title>{t.exercises_title} - Bocken</title></svelte:head>

<div class="exercises-page">
	<h1 class="sr-only">{t.exercises_title}</h1>

	<aside class="muscle-card" aria-label={isEn ? 'Filter by muscle' : 'Nach Muskel filtern'}>
		<!-- Each muscle on the figure is a link to the same search filtered by it, so
			 the body works as a filter with no script; with script the component's own
			 click handler takes over. -->
		<MuscleFilter bind:selectedGroups={muscleGroups} {lang} hrefFor={muscleRegionHref} />
	</aside>

	<div class="exercises-content">
		<!-- A real GET form, so the search runs without script; with script the list
			 filters as you type and this never submits. The other filters ride along as
			 hidden fields, so searching narrows the list instead of restarting it. -->
		<form class="search-bar" method="get" action={page.url.pathname}>
			<Search size={16} />
			<input type="text" name="q" placeholder={t.search_exercises} bind:value={query} />
			{#if typeFilter !== 'all'}<input type="hidden" name="type" value={typeFilter} />{/if}
			{#each equipmentFilters as eq (eq)}<input type="hidden" name="eq" value={eq} />{/each}
			{#each muscleGroups as g (g)}<input type="hidden" name="muscle" value={g} />{/each}
			<button type="submit" class="search-submit">{t.search_submit}</button>
		</form>

		<div class="type-toggle" role="tablist" aria-label={isEn ? 'Exercise type filter' : 'Filter nach Übungsart'}>
			{#each TYPE_TABS as tab (tab.value)}
				{@const active = typeFilter === tab.value}
				{@const Icon = tab.icon}
				<a
					role="tab"
					aria-selected={active}
					class="type-btn"
					class:active
					href={filterHref('type', tab.value)}
					onclick={(e) => { e.preventDefault(); typeFilter = /** @type {any} */ (tab.value); }}
				>
					{#if Icon}
						<Icon size={14} strokeWidth={2.2} />
					{:else}
						<ActivityIcon activity="running" size={14} />
					{/if}
					<span>{tab.label}</span>
				</a>
			{/each}
		</div>

		<section class="pill-group">
			<div class="pill-group-header">
				<span class="pill-group-label">{isEn ? 'Equipment' : 'Ausrüstung'}</span>
				{#if equipmentFilters.length > 0}
					{@const bare = currentParams()}
					<a
						class="mini-clear"
						href={clearedHref((bare.delete('eq'), bare))}
						onclick={(e) => { e.preventDefault(); equipmentFilters = []; }}
					>{isEn ? 'clear' : 'löschen'}</a>
				{/if}
			</div>
			<div class="pill-scroll">
				{#each filterOptions.equipment as eq (eq)}
					{@const active = equipmentFilters.includes(eq)}
					<a
						class="chip equipment-chip"
						class:active
						aria-current={active ? 'true' : undefined}
						href={filterHref('eq', eq, true)}
						onclick={(e) => { e.preventDefault(); toggleEquipment(eq); }}
					>
						<EquipmentIcon equipment={eq} size={14} strokeWidth={2.2} />
						<span>{equipmentLabel(eq)}</span>
					</a>
				{/each}
			</div>
		</section>

		<section class="pill-group">
			<div class="pill-group-header">
				<span class="pill-group-label">{isEn ? 'Muscle Group' : 'Muskelgruppe'}</span>
				{#if muscleGroups.length > 0}
					{@const bare = currentParams()}
					<a
						class="mini-clear"
						href={clearedHref((bare.delete('muscle'), bare))}
						onclick={(e) => { e.preventDefault(); muscleGroups = []; }}
					>{isEn ? 'clear' : 'löschen'}</a>
				{/if}
			</div>
			<div class="pill-scroll no-left-fade">
				{#each orderedMuscleOptions as group (group)}
					{@const active = muscleGroups.includes(group)}
					<a
						class="chip muscle-chip"
						class:active
						aria-current={active ? 'true' : undefined}
						href={filterHref('muscle', group, true)}
						onclick={(e) => { e.preventDefault(); toggleMuscle(group); }}
					>{muscleLabel(group)}</a>
				{/each}
			</div>
		</section>

		<ul class="exercise-list">
			{#each filtered as exercise (exercise.id)}
				<li>
					<a href={resolve('/fitness/[exercises=fitnessExercises]/[id]', { exercises: sl.exercises, id: exercise.id })} class="exercise-row">
						<span class="exercise-text">
							<span class="exercise-name">{exercise.localName}</span>
							<ExerciseChips {exercise} {lang} showTarget={true} size="sm" />
						</span>
						{#if exercise.thumbnail}
							<ExerciseThumbnail src={exercise.thumbnail} icon={exercise.icon} />
						{/if}
					</a>
				</li>
			{/each}
			{#if filtered.length === 0}
				<li class="no-results">{t.no_exercises_match}</li>
			{/if}
		</ul>
	</div>
</div>

<style>
	/* Default (mobile + tablet): single column, card on top */
	.exercises-page {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		max-width: 620px;
		margin: 0 auto;
		position: relative;
	}

	.exercises-content {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
	}

	.muscle-card {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		padding: 0.85rem 1rem 0.75rem;
	}

	/* Tablet + wide: two-column sidebar layout (card fixed on the left) */
	@media (min-width: 900px) {
		.exercises-page {
			display: grid;
			grid-template-columns: 200px minmax(0, 620px);
			gap: 1.5rem;
			max-width: calc(200px + 1.5rem + 620px);
			width: 100%;
			align-items: start;
		}

		.muscle-card {
			position: sticky;
			top: calc(8.5rem + env(safe-area-inset-top, 0px));
			padding: 1rem 0.9rem 0.85rem;
		}
	}

	/* Wide: larger sidebar so the figure pair gets meaningful size */
	@media (min-width: 1180px) {
		.exercises-page {
			grid-template-columns: 460px minmax(0, 720px);
			gap: 2rem;
			max-width: calc(460px + 2rem + 720px);
		}

		.muscle-card {
			padding: 1.1rem 1.2rem 0.95rem;
		}
	}

	.search-bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.6rem 0.75rem;
		background: var(--color-surface);
		border-radius: 8px;
		box-shadow: var(--shadow-sm);
		color: var(--color-text-secondary);
	}
	.search-bar input {
		flex: 1;
		background: transparent;
		border: none;
		color: inherit;
		font-size: 0.9rem;
		outline: none;
	}
	.search-bar input::placeholder {
		color: var(--color-text-muted);
	}
	/* Pill group filters (equipment + muscle) */
	.pill-group {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.pill-group-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding-inline: 0.1rem;
	}
	.pill-group-label {
		font-size: 0.65rem;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-tertiary);
	}
	.mini-clear {
		all: unset;
		-webkit-tap-highlight-color: transparent;
		font-size: 0.65rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-text-secondary);
		cursor: pointer;
	}
	.mini-clear:hover {
		color: var(--color-primary);
	}
	.pill-scroll {
		display: flex;
		gap: 0.4rem;
		overflow-x: auto;
		scrollbar-width: none;
		padding: 0.15rem 0.1rem 0.35rem;
		mask-image: linear-gradient(to right, transparent 0, #000 0.6rem, #000 calc(100% - 0.6rem), transparent 100%);
	}
	.pill-scroll.no-left-fade {
		mask-image: linear-gradient(to right, #000 0, #000 calc(100% - 0.6rem), transparent 100%);
	}
	.pill-scroll::-webkit-scrollbar {
		display: none;
	}
	.chip {
		all: unset;
		-webkit-tap-highlight-color: transparent;
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.35rem 0.75rem;
		border-radius: var(--radius-pill, 1000px);
		background: var(--color-bg-tertiary);
		color: var(--color-text-secondary);
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.01em;
		text-transform: capitalize;
		cursor: pointer;
		white-space: nowrap;
		border: 1px solid transparent;
		transition: background var(--transition-fast, 100ms), color var(--transition-fast, 100ms), border-color var(--transition-fast, 100ms), transform var(--transition-fast, 100ms), box-shadow var(--transition-fast, 100ms);
	}
	.chip :global(svg) {
		flex-shrink: 0;
	}
	.chip:hover {
		background: var(--color-bg-elevated);
		color: var(--color-text-primary);
		transform: scale(1.04);
	}
	.chip:active {
		transform: scale(0.96);
	}
	.chip.active {
		background: var(--color-primary);
		color: var(--color-text-on-primary);
		border-color: var(--color-primary);
		box-shadow: var(--shadow-sm);
	}
	.chip.equipment-chip :global(svg) {
		opacity: 0.85;
	}
	.chip.equipment-chip.active :global(svg) {
		opacity: 1;
	}
	.type-toggle {
		display: flex;
		gap: 0.25rem;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-pill, 100px);
		padding: 0.2rem;
	}
	/* Every filter is a link to the same search with that one flipped, so the link
	   forms have to look like the controls they replace rather than like prose. */
	.type-btn,
	a.chip,
	a.mini-clear {
		text-decoration: none;
	}
	/* Pressed state came from aria-pressed on a button; a link says it with
	   aria-current, and the class the click handler sets covers the scripted case. */
	a.chip[aria-current='true'] {
		text-decoration: none;
	}

	/* The search runs as you type where there is script to run; where there is none,
	   this is how the query is sent. */
	.search-submit {
		display: none;
	}
	@media (scripting: none) {
		.search-submit {
			display: inline-flex;
			align-items: center;
			padding: 0.35rem 0.8rem;
			margin-left: 0.35rem;
			border: none;
			border-radius: var(--radius-pill);
			background: var(--color-primary);
			color: var(--color-text-on-primary);
			font-size: 0.8rem;
			font-weight: 600;
			cursor: pointer;
		}
	}

	.type-btn {
		all: unset;
		-webkit-tap-highlight-color: transparent;
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		text-align: center;
		padding: 0.35rem 0.6rem;
		border-radius: var(--radius-pill, 100px);
		font-size: 0.75rem;
		font-weight: 600;
		white-space: nowrap;
		color: var(--color-text-secondary);
		cursor: pointer;
		transition: background 0.15s, color 0.15s;
	}
	.type-btn :global(svg) {
		flex-shrink: 0;
		opacity: 0.8;
	}
	.type-btn.active :global(svg) {
		opacity: 1;
	}
	.type-btn:hover {
		color: var(--color-text-primary);
	}
	.type-btn.active {
		background: var(--color-primary);
		color: var(--color-text-on-primary);
	}
	.exercise-list {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.exercise-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		box-sizing: border-box;
		min-height: 3.6rem;
		padding: 0.5rem 0;
		text-decoration: none;
		color: inherit;
		border-bottom: 1px solid var(--color-border);
	}
	.exercise-row:hover {
		background: var(--color-surface-hover);
	}
	.exercise-text {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		flex: 1;
		min-width: 0;
	}
	.exercise-name {
		font-weight: 600;
		font-size: 0.9rem;
	}
	.no-results {
		text-align: center;
		color: var(--color-text-secondary);
		padding: 2rem 0;
	}
</style>
