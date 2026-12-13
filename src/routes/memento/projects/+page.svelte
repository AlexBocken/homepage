<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import QuickAdd from '#lib/components/memento/QuickAdd.svelte';
	import { resolve } from '$app/paths';
	import QueryInput from '#lib/components/memento/QueryInput.svelte';
	import { page } from '$app/state';
	import Avatar from '#lib/components/memento/Avatar.svelte';
	import ProjectForm, { type MemberInput, type PersonLite } from '#lib/components/memento/ProjectForm.svelte';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { compareFuzzyDesc, formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { attrSlug } from '#lib/memento/search.ts';
	import { myAvatarUrl } from '#lib/memento/me.ts';
	import { parseQuery, rank } from '#lib/memento/query.ts';
	import { PROJECT_SCHEMA, buildProjectSubjects, buildVocab } from '#lib/memento/schemas.ts';
	import { contactName, emptyProjectInput, primaryPhoto, type ContactDTO, type ProjectDTO, type ProjectInput, tagStyle, tagUsage } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const index = $derived(data.index);
	const companyById = $derived(new Map(index.companies.map((c) => [c._id, c])));
	const topicUsage = $derived(tagUsage(index.projects.map((p) => p.topics)));
	const topics = $derived(topicUsage.tags);
	const me = $derived(data.session?.user);
	const myFace = $derived(myAvatarUrl(me));
	const myName = $derived(me?.name || me?.nickname || '');
	const membersOf = $derived.by(() => {
		const out: Record<string, ContactDTO[]> = {};
		for (const c of index.contacts) {
			if (c.archived) continue;
			for (const r of c.projects) (out[r.projectId] ??= []).push(c);
		}
		return out;
	});

	let q = $state(page.url.searchParams.get('q') ?? '');
	let creating = $state(false);
	/** The corner "+": open the form at the top and put the cursor in it. */
	async function openCreate() {
		creating = true;
		await tick();
		const el = document.getElementById('project-name');
		el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		el?.focus({ preventScroll: true });
	}

	$effect(() => {
		const qs = q ? `?q=${encodeURIComponent(q)}` : '';
		if (qs !== window.location.search) history.replaceState(history.state, '', window.location.pathname + qs);
	});
	const vocab = $derived(buildVocab(index, attrSlug));
	const parsed = $derived(parseQuery(q, PROJECT_SCHEMA));
	const matchIds = $derived(new Set(rank(buildProjectSubjects(index), parsed).map((r) => r.item.project._id)));
	const matches = (p: ProjectDTO) => matchIds.has(p._id);

	// Grouped by client (A–Z), projects newest first, "no client" last.
	const groups = $derived.by(() => {
		const byClient: Record<string, ProjectDTO[]> = {};
		for (const p of index.projects.filter(matches)) (byClient[p.clientId ?? ''] ??= []).push(p);
		return Object.entries(byClient)
			.map(([id, projects]) => ({
				id,
				name: id ? (companyById.get(id)?.name ?? '?') : t.no_client,
				projects: projects.sort((a, b) => compareFuzzyDesc(a.period, b.period) || a.name.localeCompare(b.name))
			}))
			.sort((a, b) => (!a.id ? 1 : !b.id ? -1 : a.name.localeCompare(b.name)));
	});

	const people = $derived<PersonLite[]>(
		index.contacts.map((c) => ({
			_id: c._id,
			name: contactName(c),
			photo: primaryPhoto(c)?.file ?? null,
			lastContactAt: c.lastContactAt,
			archived: c.archived,
			worksAt: c.employment.filter((e) => !e.ended).map((e) => e.companyId)
		}))
	);

	async function create(input: ProjectInput, members: MemberInput[] | null) {
		const p = await api<ProjectDTO>('/projects', 'POST', input);
		if (members?.length) await api(`/projects/${p._id}/members`, 'PUT', members);
		await goto(resolve('/memento/projects/[id]', { id: slugParam(p._id, p.name) }));
	}
</script>

<svelte:head><title>{t.projects} · Memento</title></svelte:head>

{#if !creating}<QuickAdd onclick={openCreate} label={t.new_project} />{/if}

<header class="head">
	<h1>{t.projects}</h1>
</header>

{#if creating}
	<section class="m-card new">
		<h2>{t.new_project}</h2>
		<ProjectForm
			initial={emptyProjectInput()}
			companies={index.companies}
			{topics}
			topicCounts={topicUsage.counts}
			{people}
			{lang}
			submitLabel={t.create}
			onsubmit={create}
			oncancel={() => (creating = false)}
		/>
	</section>
{/if}

{#if index.projects.length}
	<div class="find">
		<QueryInput bind:value={q} {vocab} warnings={parsed.warnings} schema={PROJECT_SCHEMA} {lang} placeholder={t.q_placeholder_project} />
	</div>

	{#each groups as g (g.id)}
		<section class="client">
			<h2>
				{#if g.id}<a href={resolve('/memento/companies/[id]', { id: slugParam(g.id, g.name) })}><CompanyMark company={companyById.get(g.id)} />{g.name}</a>{:else}{g.name}{/if}
			</h2>
			<ul class="projects">
				{#each g.projects as p (p._id)}
					{@const people = membersOf[p._id] ?? []}
					{@const withMe = p.me.involved ? 1 : 0}
					<li>
						<div class="what">
							<a class="name" href={resolve('/memento/projects/[id]', { id: slugParam(p._id, p.name) })}>{p.name}</a>
							<span class="meta">
								{#if p.period}<span>{formatFuzzy(p.period, lang)}</span>{/if}
								{#if p.status && p.status !== 'done'}<span>{enumLabel(t, 'ps_', p.status)}</span>{/if}
								{#if p.me.involved}<span class="me">{t.me}{p.me.role ? `: ${p.me.role}` : ''}</span>{/if}
							</span>
							{#if p.topics.length}
								<span class="topics">
									{#each p.topics as tp (tp)}
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string -->
										<a class="m-tag hued" style={tagStyle(tp)} href={resolve('/memento') + `?q=${encodeURIComponent('topic:' + tp)}`}>{tp}</a>
									{/each}
								</span>
							{/if}
						</div>
						{#if people.length || withMe}
							{@const shown = people.slice(0, 5 - withMe)}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string -->
							<a class="faces" href={resolve('/memento') + `?project=${p._id}`} aria-label="{people.length + withMe} {people.length + withMe === 1 ? t.person : t.people}">
								{#if withMe}<Avatar src={myFace} name={myName || t.me} size={30} />{/if}
								{#each shown as c (c._id)}
									<Avatar file={primaryPhoto(c)?.file} name={contactName(c)} size={30} />
								{/each}
								{#if people.length > shown.length}<span class="more">+{people.length - shown.length}</span>{/if}
							</a>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="m-muted">{t.no_results}</p>
	{/each}
{:else if !creating}
	<p class="empty">{t.no_projects}</p>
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
	.new {
		margin-bottom: 1.5rem;
	}
	.find {
		margin-bottom: 0.5rem;
	}
	.client {
		margin-top: 2rem;
	}
	.client h2 {
		font-size: 1.3rem;
		margin: 0 0 0.25rem;
	}
	.client h2 a {
		color: inherit;
		text-decoration: none;
	}
	.client h2 a:hover {
		text-decoration: underline;
	}
	.projects {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.projects li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		min-width: 0;
	}
	.name {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 1.1rem;
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.name:hover {
		color: var(--color-primary);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem 0.9rem;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.me {
		color: var(--color-primary);
	}
	.topics {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.topics .m-tag {
		text-decoration: none;
	}
	/* Overlapping faces: who was on it, at a glance. */
	.faces {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		text-decoration: none;
		color: var(--color-text-secondary);
	}
	.faces :global(.avatar) {
		box-shadow: 0 0 0 2px var(--color-bg-primary);
	}
	.faces :global(.avatar + .avatar) {
		margin-left: -0.55rem;
	}
	.more {
		margin-left: 0.4rem;
		font-size: 0.85rem;
	}
	.empty {
		color: var(--color-text-secondary);
		max-width: 34rem;
		line-height: 1.5;
	}
</style>
