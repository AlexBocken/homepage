<script lang="ts">
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import QuickAdd from '#lib/components/memento/QuickAdd.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import QueryInput from '#lib/components/memento/QueryInput.svelte';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import EventEditor from '#lib/components/memento/EventEditor.svelte';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { compareFuzzyDesc, formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { parseQuery, rank } from '#lib/memento/query.ts';
	import { EVENT_SCHEMA, buildEventSubjects, buildVocab } from '#lib/memento/schemas.ts';
	import { attrSlug } from '#lib/memento/search.ts';
	import { contactName, primaryPhoto, tagUsage, type EventDTO } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const index = $derived(data.index);
	const companyById = $derived(new Map(index.companies.map((c) => [c._id, c])));
	const projectById = $derived(new Map(index.projects.map((p) => [p._id, p])));
	const nameById = $derived(new Map(index.contacts.map((c) => [c._id, contactName(c)])));
	const contactNames = $derived(
		index.contacts.map((c) => ({ _id: c._id, name: contactName(c), photo: primaryPhoto(c)?.file ?? null, lastContactAt: c.lastContactAt, archived: c.archived }))
	);

	let q = $state(page.url.searchParams.get('q') ?? '');
	let adding = $state(false);
	/** The corner "+": open the form at the top and put the cursor in it. */
	async function openCreate() {
		adding = true;
		await tick();
		const el = document.getElementById('event-title');
		el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		el?.focus({ preventScroll: true });
	}
	$effect(() => {
		const qs = q ? `?q=${encodeURIComponent(q)}` : '';
		if (qs !== window.location.search) history.replaceState(history.state, '', window.location.pathname + qs);
	});

	// Event tags in use, most used first — the form's pills.
	const eventTags = $derived(tagUsage(index.events.map((e) => e.tags)));
	const subjects = $derived(buildEventSubjects(index));
	const vocab = $derived(buildVocab(index, attrSlug));
	const parsed = $derived(parseQuery(q, EVENT_SCHEMA));
	// A timeline: matches stay in date order, newest first.
	const matches = $derived(
		rank(subjects, parsed)
			.map((r) => r.item.event)
			.sort((a, b) => compareFuzzyDesc(a.date, b.date))
	);
	const years = $derived.by(() => {
		const groups: { year: string; events: EventDTO[] }[] = [];
		for (const ev of matches) {
			const y = ev.date ? ev.date.end.slice(0, 4) : t.no_date;
			let g = groups.find((x) => x.year === y);
			if (!g) groups.push((g = { year: y, events: [] }));
			g.events.push(ev);
		}
		return groups;
	});

	async function created(ev: EventDTO) {
		await goto(resolve('/memento/events/[id]', { id: ev._id }), { refreshAll: true });
	}
	const who = (ev: EventDTO) => {
		const names = ev.contactIds.map((id) => nameById.get(id) ?? '?');
		return names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ');
	};
</script>

<svelte:head><title>{t.events} · Memento</title></svelte:head>

{#if !adding && index.contacts.length}<QuickAdd onclick={openCreate} label={t.add_event} />{/if}

<header class="head">
	<h1>{t.events}</h1>
</header>

{#if adding}
	<EventEditor
		{contactNames}
		companies={index.companies}
		projects={index.projects}
		tagSuggestions={eventTags.tags}
		tagCounts={eventTags.counts}
		{lang}
		onsaved={created}
		oncancel={() => (adding = false)}
	/>
{/if}

{#if index.events.length}
	<div class="find">
		<QueryInput bind:value={q} {vocab} warnings={parsed.warnings} schema={EVENT_SCHEMA} {lang} placeholder={t.q_placeholder_event} />
	</div>
	<p class="count" aria-live="polite">{matches.length ? `${matches.length} ${t.events}` : t.no_results}</p>

	{#each years as g (g.year)}
		<section class="year">
			<h2>{g.year}</h2>
			<ol class="events">
				{#each g.events as ev (ev._id)}
					{@const co = ev.companyId ? companyById.get(ev.companyId) : null}
					{@const pr = ev.projectId ? projectById.get(ev.projectId) : null}
					<li data-type={ev.type}>
						<span class="m-dot" aria-hidden="true"></span>
						<span class="when">{formatFuzzy(ev.date, lang) || t.no_date}</span>
						<span class="what">
							<a class="title" href={resolve('/memento/events/[id]', { id: ev._id })}>{ev.title}</a>
							<span class="meta">
								<span>{enumLabel(t, 'ev_', ev.type)}</span>
								{#if ev.contactIds.length}<span>{who(ev)}</span>{/if}
								{#if co}<span><CompanyMark company={co} />{co.name}</span>{/if}
								{#if pr}<span>{pr.name}</span>{/if}
							</span>
						</span>
					</li>
				{/each}
			</ol>
		</section>
	{/each}
{:else if !adding}
	<p class="empty">{t.no_events_hint}</p>
{/if}

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
	}
	.head + :global(.event-editor) {
		margin-bottom: 1.5rem;
	}
	.count {
		margin: 1.1rem 0 0.5rem;
		font-family: var(--m-serif);
		color: var(--color-text-secondary);
	}
	/* Year in the margin, events on a rule — the contact timeline, for everyone. */
	.year {
		display: grid;
		grid-template-columns: 4.5rem 1fr;
		gap: 1rem;
		margin-top: 1.5rem;
	}
	.year h2 {
		font-size: 1.25rem;
		margin: 0.3rem 0 0;
		color: var(--color-text-secondary);
	}
	@media (max-width: 560px) {
		.year {
			grid-template-columns: 1fr;
			gap: 0.25rem;
		}
	}
	.events {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.events li {
		display: grid;
		grid-template-columns: auto 7.5rem 1fr;
		gap: 0.75rem;
		align-items: baseline;
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	@media (max-width: 560px) {
		.events li {
			grid-template-columns: auto 1fr;
		}
		.when {
			grid-column: 2;
		}
		.what {
			grid-column: 2;
		}
	}
	.events .m-dot {
		align-self: center;
	}
	.when {
		color: var(--color-text-secondary);
		font-size: 0.88rem;
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}
	.title {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 1.05rem;
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.title:hover {
		color: var(--color-primary);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem 0.9rem;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.empty {
		color: var(--color-text-secondary);
		max-width: 34rem;
		line-height: 1.5;
	}
</style>
