<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PersonPrint from '$lib/components/memento/PersonPrint.svelte';
	import CompanyMark from '$lib/components/memento/CompanyMark.svelte';
	import EventEditor from '$lib/components/memento/EventEditor.svelte';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import { confirm } from '$lib/js/confirmDialog.svelte';
	import { languageStore } from '$lib/stores/language.svelte';
	import { m, enumLabel, mementoLang } from '$lib/js/mementoI18n';
	import { api } from '$lib/memento/api';
	import { formatFuzzy } from '$lib/memento/fuzzyDate';
	import { contactName, currentJobs, primaryPhoto, tagStyle } from '$lib/memento/types';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const ev = $derived(data.event);
	const company = $derived(ev.companyId ? data.companies.find((c) => c._id === ev.companyId) : null);
	const project = $derived(ev.projectId ? data.projects.find((p) => p._id === ev.projectId) : null);
	const client = $derived(project?.clientId ? data.companies.find((c) => c._id === project.clientId) : null);
	const companyById = $derived(new Map(data.companies.map((c) => [c._id, c])));
	const people = $derived([...data.people].sort((a, b) => contactName(a).localeCompare(contactName(b))));

	let editing = $state(false);
	let errorMsg = $state('');

	function jobLine(c: (typeof data.people)[number]) {
		const job = currentJobs(c)[0];
		if (!job) return '';
		const co = companyById.get(job.companyId)?.name ?? '';
		return job.role && co ? `${job.role} ${t.works_as} ${co}` : job.role || co;
	}

	async function saved() {
		editing = false;
		await invalidateAll();
	}

	async function remove() {
		if (!(await confirm(t.confirm_delete_event, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		try {
			await api(`/events/${ev._id}`, 'DELETE');
			await goto(resolve('/memento/events'), { invalidateAll: true });
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		}
	}
</script>

<svelte:head><title>{ev.title} · Memento</title></svelte:head>

<a class="back" href={resolve('/memento/events')}>← {t.events}</a>

<header class="head" data-type={ev.type}>
	<div class="title">
		<p class="kind"><span class="m-dot" aria-hidden="true"></span>{enumLabel(t, 'ev_', ev.type)}</p>
		<h1>{ev.title}</h1>
		<p class="facts">
			<span>{formatFuzzy(ev.date, lang) || t.no_date}</span>
			{#if ev.location}<span>{ev.location}</span>{/if}
		</p>
	</div>
	{#if !editing}
		<div class="actions">
			<button type="button" class="m-btn" onclick={() => (editing = true)}><Pencil size={15} /> {t.edit}</button>
			<button type="button" class="m-btn icon danger" onclick={remove} aria-label={t.delete} title={t.delete}><Trash size={16} /></button>
		</div>
	{/if}
</header>

{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}

{#if editing}
	{#key ev._id}
		<EventEditor
			event={ev}
			contactNames={data.contactNames}
			companies={data.companies}
			projects={data.projects}
			tagSuggestions={data.eventTags}
			tagCounts={data.eventTagCounts}
			{lang}
			onsaved={saved}
			oncancel={() => (editing = false)}
		/>
	{/key}
{:else}
	{#if company || project || ev.tags.length}
		<dl class="links">
			{#if company}
				<div>
					<dt>{t.event_company}</dt>
					<dd>
						<a class="m-link" href={resolve('/memento/companies/[id]', { id: company._id })}><CompanyMark {company} />{company.name}</a>
					</dd>
				</div>
			{/if}
			{#if project}
				<div>
					<dt>{t.project}</dt>
					<dd>
						<a class="m-link" href={resolve('/memento/projects/[id]', { id: project._id })}>{project.name}</a>
						{#if client}<span class="m-muted">{t.for_client} <CompanyMark company={client} />{client.name}</span>{/if}
					</dd>
				</div>
			{/if}
			{#if ev.tags.length}
				<div>
					<dt>{t.tags}</dt>
					<dd class="tags">
						{#each ev.tags as tg (tg)}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string -->
							<a class="m-tag hued" style={tagStyle(tg)} href={resolve('/memento/events') + `?q=${encodeURIComponent('#' + tg)}`}>{tg}</a>
						{/each}
					</dd>
				</div>
			{/if}
		</dl>
	{/if}
	{#if ev.description}<p class="description">{ev.description}</p>{/if}
{/if}

<section class="block">
	<h2>{t.participants}</h2>
	<ul class="people">
		{#each people as c (c._id)}
			<li>
				<PersonPrint
					href={resolve('/memento/c/[id]', { id: c._id })}
					name={contactName(c)}
					file={primaryPhoto(c)?.file}
					line={jobLine(c)}
					lineCompany={companyById.get(currentJobs(c)[0]?.companyId ?? '')}
					muted={c.archived}
				/>
			</li>
		{/each}
	</ul>
</section>

<style>
	.back {
		display: inline-block;
		margin-bottom: 0.75rem;
		font-size: 0.9rem;
		color: var(--color-text-secondary);
		text-decoration: none;
	}
	.back:hover {
		color: var(--color-primary);
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		align-items: flex-start;
		padding-left: 1rem;
		border-left: 4px solid var(--m-ev, var(--m-ev-other));
	}
	.title {
		min-width: 0;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		margin: 0;
		color: var(--color-text-secondary);
		font-size: 0.9rem;
	}
	.head h1 {
		margin: 0.2rem 0 0.35rem;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 1rem;
		margin: 0;
		color: var(--color-text-secondary);
	}
	.actions {
		display: flex;
		gap: 0.4rem;
		flex: 0 0 auto;
	}
	.links {
		margin: 1.5rem 0 0;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.links > div {
		display: grid;
		grid-template-columns: 7rem 1fr;
		gap: 1rem;
		align-items: baseline;
	}
	.links dt {
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.links dd {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 0.75rem;
		align-items: baseline;
	}
	.description {
		white-space: pre-wrap;
		max-width: 65ch;
		line-height: 1.6;
		margin: 1.25rem 0 0;
		font-family: var(--m-serif);
		font-size: 1.08rem;
	}
	.block {
		margin-top: 2.25rem;
	}
	.block h2 {
		font-size: 1.35rem;
		margin: 0 0 0.9rem;
	}
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 1.25rem 1rem;
	}
</style>
