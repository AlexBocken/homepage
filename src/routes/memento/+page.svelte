<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import QueryInput from '#lib/components/memento/QueryInput.svelte';
	import DatePicker from '#lib/components/DatePicker.svelte';
	import Toggle from '#lib/components/Toggle.svelte';
	import PersonPrint from '#lib/components/memento/PersonPrint.svelte';
	import QuickAdd from '#lib/components/memento/QuickAdd.svelte';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { activeFilterCount, attrSlug, buildDocs, emptyFilters, filtersFromParams, filtersToParams, search, type Filters } from '#lib/memento/search.ts';
	import { parseQuery } from '#lib/memento/query.ts';
	import { CONTACT_SCHEMA, buildVocab } from '#lib/memento/schemas.ts';
	import { contactName, currentJobs, primaryPhoto, tagStyle, EVENT_TYPES, PROJECT_SIDES, RELATIONSHIP_TYPES, STATUSES } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const docs = $derived(buildDocs(data.index));
	let f = $state<Filters>(filtersFromParams(page.url.searchParams));
	// svelte-ignore state_referenced_locally
	let showFilters = $state(activeFilterCount(f) > 0);

	const slugs = $derived(data.index.attributes.map((a) => attrSlug(a.label)));
	const vocab = $derived(buildVocab(data.index, attrSlug));
	const parsed = $derived(parseQuery(f.q, CONTACT_SCHEMA, slugs));
	const hits = $derived(search(docs, f, new Date(), parsed));
	const nFilters = $derived(activeFilterCount(f));
	const companyById = $derived(new Map(data.index.companies.map((c) => [c._id, c])));
	const contactNameById = $derived(new Map(data.index.contacts.map((c) => [c._id, contactName(c)])));

	const allTags = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const c of data.index.contacts) for (const tg of c.tags) counts[tg] = (counts[tg] ?? 0) + 1;
		return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
	});
	const distinct = (vals: string[]) => [...new Set(vals.filter(Boolean))].sort((a, b) => a.localeCompare(b));
	const countries = $derived(distinct(data.index.contacts.map((c) => c.location.country)));
	const nationalities = $derived(distinct(data.index.contacts.flatMap((c) => c.nationality)));
	const languagesList = $derived(distinct(data.index.contacts.flatMap((c) => c.languages)));
	const projects = $derived(data.index.projects ?? []);
	const clients = $derived(
		distinct(projects.map((p) => p.clientId ?? '')).map((id) => ({ id, name: companyById.get(id)?.name ?? '?' })).sort((a, b) => a.name.localeCompare(b.name))
	);
	const topics = $derived(distinct(projects.flatMap((p) => p.topics)));
	const introducers = $derived(
		distinct(data.index.contacts.map((c) => c.met.introducedBy ?? '')).map((id) => ({ id, name: contactNameById.get(id) ?? '?' }))
	);

	// Keep the URL in step with the filters (shareable/bookmarkable, back-safe).
	const searchString = $derived.by(() => {
		const qs = filtersToParams(f).toString();
		return qs ? `?${qs}` : '';
	});
	$effect(() => {
		// Native history API (as elsewhere in the repo): SvelteKit picks it up
		// without a navigation, so typing in the search box never reloads data.
		if (searchString !== window.location.search) {
			history.replaceState(history.state, '', window.location.pathname + searchString);
		}
	});

	function cycleTag(tag: string) {
		if (f.tags.includes(tag)) {
			f.tags = f.tags.filter((x) => x !== tag);
			f.notTags = [...f.notTags, tag];
		} else if (f.notTags.includes(tag)) {
			f.notTags = f.notTags.filter((x) => x !== tag);
		} else {
			f.tags = [...f.tags, tag];
		}
	}
	function clearFilters() {
		f = { ...emptyFilters(), q: f.q };
	}
	const fieldLabel = (field: string) => (t as Record<string, string>)[`field_${field}`] ?? field;
	function jobLine(c: (typeof data.index.contacts)[number]): string {
		const job = currentJobs(c)[0];
		if (!job) return '';
		const co = companyById.get(job.companyId)?.name ?? '';
		return job.role && co ? `${job.role} ${t.works_as} ${co}` : job.role || co;
	}
</script>

<svelte:head><title>Memento</title></svelte:head>

<QuickAdd href={resolve('/memento/new')} label={t.add_contact} />

<div class="with-rail">
	<aside id="memento-filters" class={['rail', { open: showFilters }]} aria-label={t.filters}>
		<div class="rail-head">
			<h2>{t.filters}</h2>
			{#if nFilters}<button type="button" class="link-btn" onclick={clearFilters}>{t.clear_filters}</button>{/if}
		</div>

		{#if allTags.length}
			<fieldset class="facet">
				<legend>
					{t.f_tags}
					<button type="button" class="link-btn" onclick={() => (f.tagMode = f.tagMode === 'all' ? 'any' : 'all')}>
						{f.tagMode === 'all' ? t.f_tag_mode_all : t.f_tag_mode_any}
					</button>
				</legend>
				<div class="tags">
					{#each allTags as [tag, n] (tag)}
						<button
							type="button"
							class={['tag-chip', 'hued', { on: f.tags.includes(tag), not: f.notTags.includes(tag) }]}
							style={tagStyle(tag)}
							aria-pressed={f.tags.includes(tag) ? 'true' : f.notTags.includes(tag) ? 'mixed' : 'false'}
							onclick={() => cycleTag(tag)}
						>
							{f.notTags.includes(tag) ? '−' : ''}{tag} <small>{n}</small>
						</button>
					{/each}
				</div>
				<p class="m-hint">{t.f_tag_hint}</p>
			</fieldset>
		{/if}

		<fieldset class="facet">
			<legend>{t.f_who}</legend>
			<label class="m-field">
				<span>{t.f_relationship}</span>
				<select id="f-rel" bind:value={f.relationshipType}>
					<option value="">{t.any}</option>
					{#each RELATIONSHIP_TYPES as r (r)}<option value={r}>{enumLabel(t, 'rel_', r)}</option>{/each}
				</select>
			</label>
			<label class="m-field">
				<span>{t.f_closeness_min}</span>
				<select bind:value={f.closenessMin}>
					<option value={null}>{t.any}</option>
					{#each [1, 2, 3, 4, 5] as n (n)}<option value={n}>{'●'.repeat(n)}{'○'.repeat(5 - n)}</option>{/each}
				</select>
			</label>
			<label class="m-field">
				<span>{t.f_status}</span>
				<select bind:value={f.status}>
					<option value="">{t.any}</option>
					{#each STATUSES as s (s)}<option value={s}>{enumLabel(t, 'status_', s)}</option>{/each}
				</select>
			</label>
			<label class="m-field">
				<span>{t.f_company}</span>
				<select id="f-company" bind:value={f.company}>
					<option value="">{t.any}</option>
					{#each data.index.companies as c (c._id)}<option value={c._id}>{c.name}</option>{/each}
				</select>
			</label>
			{#if f.company}
				<select aria-label={t.f_company} bind:value={f.companyMode}>
					<option value="ever">{t.f_company_ever}</option>
					<option value="current">{t.f_company_current}</option>
				</select>
			{/if}
			{#if countries.length}
				<label class="m-field">
					<span>{t.f_country}</span>
					<select bind:value={f.country}>
						<option value="">{t.any}</option>
						{#each countries as v (v)}<option value={v}>{v}</option>{/each}
					</select>
				</label>
			{/if}
			{#if nationalities.length}
				<label class="m-field">
					<span>{t.f_nationality}</span>
					<select bind:value={f.nationality}>
						<option value="">{t.any}</option>
						{#each nationalities as v (v)}<option value={v}>{v}</option>{/each}
					</select>
				</label>
			{/if}
			{#if languagesList.length}
				<label class="m-field">
					<span>{t.f_language}</span>
					<select bind:value={f.language}>
						<option value="">{t.any}</option>
						{#each languagesList as v (v)}<option value={v}>{v}</option>{/each}
					</select>
				</label>
			{/if}
			{#if introducers.length}
				<label class="m-field">
					<span>{t.f_introduced_by}</span>
					<select bind:value={f.introducedBy}>
						<option value="">{t.any}</option>
						{#each introducers as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
					</select>
				</label>
			{/if}
			{#each data.index.attributes as a (a._id)}
				<label class="m-field">
					<span>{a.label}</span>
					{#if a.kind === 'text'}
						<input bind:value={f.custom[a._id]} />
					{:else}
						<select bind:value={f.custom[a._id]}>
							<option value="">{t.any}</option>
							{#each a.options as o (o)}<option value={o}>{o}</option>{/each}
						</select>
					{/if}
				</label>
			{/each}
		</fieldset>

		{#if projects.length}
			<fieldset class="facet">
				<legend>{t.f_projects}</legend>
				{#if clients.length}
					<label class="m-field">
						<span>{t.f_client}</span>
						<select id="f-client" bind:value={f.client}>
							<option value="">{t.any}</option>
							{#each clients as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
						</select>
					</label>
				{/if}
				{#if topics.length}
					<label class="m-field">
						<span>{t.f_topic}</span>
						<select id="f-topic" bind:value={f.topic}>
							<option value="">{t.any}</option>
							{#each topics as v (v)}<option value={v}>{v}</option>{/each}
						</select>
					</label>
				{/if}
				<label class="m-field">
					<span>{t.f_project}</span>
					<select id="f-project" bind:value={f.project}>
						<option value="">{t.any}</option>
						{#each projects as p (p._id)}<option value={p._id}>{p.name}</option>{/each}
					</select>
				</label>
				<label class="m-field">
					<span>{t.f_side}</span>
					<select id="f-side" bind:value={f.side}>
						<option value="">{t.any}</option>
						{#each PROJECT_SIDES as v (v)}<option value={v}>{enumLabel(t, 'side_', v)}</option>{/each}
					</select>
				</label>
			</fieldset>
		{/if}

		<fieldset class="facet">
			<legend>{t.f_when}</legend>
			<label class="m-field">
				<span>{t.f_event_type}</span>
				<select bind:value={f.eventType}>
					<option value="">{t.any}</option>
					{#each EVENT_TYPES as e (e)}<option value={e}>{enumLabel(t, 'ev_', e)}</option>{/each}
				</select>
			</label>
			<div class="m-field">
				<span>{t.f_event_from}</span>
				<DatePicker bind:value={f.from} {lang} max={f.to} />
			</div>
			<div class="m-field">
				<span>{t.f_event_to}</span>
				<DatePicker bind:value={f.to} {lang} min={f.from} />
			</div>
			<label class="m-field">
				<span>{t.f_stale} ({t.f_stale_months})</span>
				<select bind:value={f.staleMonths}>
					<option value={null}>{t.any}</option>
					{#each [3, 6, 12, 24] as n (n)}<option value={n}>{n}</option>{/each}
				</select>
			</label>
		</fieldset>

		<Toggle bind:checked={f.archived} label={t.show_archived} />
	</aside>

	<div class="main">
		<div class="search-head">
			<QueryInput bind:value={f.q} {vocab} warnings={parsed.warnings} schema={CONTACT_SCHEMA} {lang} />
			<button
				type="button"
				class="m-btn filter-btn"
				aria-expanded={showFilters}
				aria-controls="memento-filters"
				onclick={() => (showFilters = !showFilters)}
			>
				<SlidersHorizontal size={16} />
				{t.filters}{#if nFilters}<span class="badge">{nFilters}</span>{/if}
			</button>
		</div>

		{#if !data.index.contacts.length}
			<div class="empty">
				<h1>{t.empty_title}</h1>
				<p>{t.no_contacts}</p>
				<a class="m-btn primary" href={resolve('/memento/new')}>{t.add_contact}</a>
			</div>
		{:else}
			<p class="count" aria-live="polite">
				{#if hits.length}{hits.length} {hits.length === 1 ? t.person : t.people}{:else}{t.no_results}{/if}
			</p>
			<ul class="wall">
				{#each hits as h (h.doc.contact._id)}
					{@const c = h.doc.contact}
					<li>
						<PersonPrint
							href={resolve('/memento/c/[id]', { id: slugParam(c._id, contactName(c)) })}
							name={contactName(c)}
							file={primaryPhoto(c)?.file}
							line={jobLine(c)}
							lineCompany={companyById.get(currentJobs(c)[0]?.companyId ?? '')}
							muted={c.archived}
						>
							{#if h.snippet}
								<span class="snippet"><span class="where">{fieldLabel(h.snippet.field)}</span> {h.snippet.text}</span>
							{:else if c.appearance.recogniseBy}
								<span class="snippet recognise">{c.appearance.recogniseBy}</span>
							{/if}
						</PersonPrint>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.with-rail {
		display: block;
	}
	.search-head {
		display: flex;
		gap: 0.5rem;
		align-items: flex-start;
	}
	.filter-btn {
		margin-top: 0.3rem;
	}
	.filter-btn {
		flex: 0 0 auto;
	}
	.badge {
		background: var(--color-primary);
		color: var(--color-text-on-primary);
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		padding: 0 0.45rem;
		margin-left: 0.2rem;
	}

	/* Filter rail: a drawer above the results on narrow screens, a column
	   outside the 1000px content on wide ones. */
	.rail {
		display: none;
		flex-direction: column;
		gap: 1.1rem;
		padding: 1rem 0 1.25rem;
		margin-bottom: 1rem;
		border-bottom: 1px solid var(--color-border);
	}
	.rail.open {
		display: flex;
	}
	.main {
		min-width: 0;
	}
	@media (max-width: 1359px) {
		.with-rail {
			display: flex;
			flex-direction: column;
		}
		.rail {
			order: 2;
		}
		.main {
			display: contents;
		}
		.search-head {
			order: 1;
		}
		.count,
		.wall,
		.empty {
			order: 3;
		}
	}
	@media (min-width: 1360px) {
		.with-rail {
			display: grid;
			grid-template-columns: 17rem 1fr;
			gap: 2.5rem;
			align-items: start;
		}
		/* The rail scrolls on its own, and a scroll box clips on both axes. A
		   gutter on every side, cancelled by a negative margin, leaves room for
		   hover scaling, focus rings and shadows without shifting the layout. */
		.rail {
			display: flex;
			position: sticky;
			top: 4.4rem;
			max-height: calc(100vh - 5rem);
			overflow-y: auto;
			padding: 0.6rem 0.75rem 1.25rem;
			margin: -0.6rem -0.75rem 0;
			border: none;
		}
		.filter-btn {
			display: none;
		}
	}
	.rail-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.rail-head h2 {
		font-size: 1.15rem;
		margin: 0;
	}
	.facet {
		border: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.facet legend {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 0.95rem;
		padding: 0;
		margin-bottom: 0.5rem;
		display: flex;
		gap: 0.4rem;
		align-items: baseline;
	}
	.link-btn {
		border: none;
		background: none;
		padding: 0;
		color: var(--color-primary);
		cursor: pointer;
		font: inherit;
		font-family: inherit;
		font-size: 0.82rem;
		font-weight: 400;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.tag-chip {
		border: 1px solid transparent;
		background: var(--tag-bg);
		color: var(--tag-fg);
		border-radius: var(--radius-pill);
		padding: 0.2rem 0.65rem;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
		transition: scale var(--transition-fast);
	}
	.tag-chip:hover {
		scale: 1.05;
	}
	.tag-chip small {
		opacity: 0.7;
	}
	.tag-chip.on {
		background: var(--tag-solid);
		color: var(--color-bg-primary);
		font-weight: 600;
	}
	.tag-chip.on small {
		color: inherit;
	}
	.tag-chip.not {
		background: transparent;
		border-color: var(--red);
		color: var(--red);
		text-decoration: line-through;
	}
	.facet .m-hint {
		margin: 0;
	}

	.count {
		margin: 1.25rem 0 0.9rem;
		font-family: var(--m-serif);
		font-size: 1.05rem;
		color: var(--color-text-secondary);
	}

	/* The face wall. */
	.wall {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
		gap: 1.5rem 1.25rem;
	}
	@media (max-width: 560px) {
		.wall {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.85rem 0.65rem;
		}
	}
	.snippet {
		margin-top: 0.3rem;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-tertiary);
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
	}
	.where {
		color: var(--color-primary);
	}
	.recognise {
		font-family: var(--m-serif);
		font-style: italic;
	}

	.empty {
		padding: 3rem 0 2rem;
		max-width: 34rem;
	}
	.empty h1 {
		margin: 0 0 0.5rem;
	}
	.empty p {
		color: var(--color-text-secondary);
		margin: 0 0 1.25rem;
		line-height: 1.5;
	}
	@media (prefers-reduced-motion: reduce) {
		.tag-chip {
			transition: none;
		}
		.tag-chip:hover {
			scale: none;
		}
	}
</style>
