<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import Markdown from '#lib/components/memento/Markdown.svelte';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PersonPrint from '#lib/components/memento/PersonPrint.svelte';
	import ProjectForm, { type MemberInput } from '#lib/components/memento/ProjectForm.svelte';
	import EventEditor from '#lib/components/memento/EventEditor.svelte';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import { confirm } from '#lib/js/confirmDialog.svelte.ts';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { compareFuzzyDesc, formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { myAvatarUrl } from '#lib/memento/me.ts';
	import { contactName, primaryPhoto, PROJECT_SIDES, type ContactDTO, type ProjectInput, type ProjectSide, tagStyle } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const p = $derived(data.project);
	const client = $derived(p.clientId ? data.companies.find((c) => c._id === p.clientId) : null);
	const nameById = $derived(new Map(data.contactNames.map((x) => [x._id, x.name])));
	const events = $derived([...data.events].sort((a, b) => compareFuzzyDesc(a.date, b.date)));
	const roleOf = (c: ContactDTO) => c.projects.find((r) => r.projectId === p._id);
	const teams = $derived(
		PROJECT_SIDES.map((side) => ({
			side,
			people: data.members
				.filter((c) => (roleOf(c)?.side ?? 'firm') === side)
				.sort((a, b) => contactName(a).localeCompare(contactName(b)))
		}))
	);
	// Me, on our own team, when I'm part of it.
	const me = $derived(data.session?.user);
	const myFace = $derived(myAvatarUrl(me, true));
	const myName = $derived(me?.name || me?.nickname || t.me);
	const TEAM_LABEL: Record<ProjectSide, 'team_firm' | 'team_client' | 'team_partner'> = {
		firm: 'team_firm',
		client: 'team_client',
		partner: 'team_partner'
	};

	let editing = $state(false);
	let addingEvent = $state(false);
	let errorMsg = $state('');

	const initial = $derived.by((): ProjectInput => {
		const { _id, ...rest } = p;
		void _id;
		return { ...rest, clientName: '' };
	});

	const initialMembers = $derived<MemberInput[]>(
		data.members.map((c) => {
			const r = roleOf(c)!;
			return { contactId: c._id, role: r?.role ?? '', side: (r?.side ?? 'firm') as MemberInput['side'] };
		})
	);

	async function save(input: ProjectInput, members: MemberInput[] | null) {
		await api(`/projects/${p._id}`, 'PUT', input);
		if (members) await api(`/projects/${p._id}/members`, 'PUT', members);
		editing = false;
		await refreshAll();
	}

	async function remove() {
		if (!(await confirm(t.confirm_delete_project, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		try {
			await api(`/projects/${p._id}`, 'DELETE');
			await goto(resolve('/memento/projects'), { refreshAll: true });
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		}
	}

	async function eventSaved() {
		addingEvent = false;
		await refreshAll();
	}
</script>

<svelte:head><title>{p.name} · Memento</title></svelte:head>

<header class="head">
	<div class="title">
		{#if client}
			<a class="client" href={resolve('/memento/companies/[id]', { id: slugParam(client._id, client.name) })}><CompanyMark company={client} />{client.name}</a>
		{/if}
		<h1>{p.name}</h1>
		{#if p.aliases.length}<p class="aliases">{p.aliases.join(', ')}</p>{/if}
		<p class="facts">
			{#if p.period}<span>{formatFuzzy(p.period, lang)}</span>{/if}
			{#if p.status}<span>{enumLabel(t, 'ps_', p.status)}</span>{/if}
			{#if p.location}<span>{p.location}</span>{/if}
		</p>
		{#if p.topics.length}
			<p class="topics">
				{#each p.topics as tp (tp)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string -->
					<a class="m-tag hued" style={tagStyle(tp)} href={resolve('/memento') + `?q=${encodeURIComponent('topic:' + tp)}`}>{tp}</a>
				{/each}
			</p>
		{/if}
	</div>
	<div class="actions">
		<button type="button" class="m-btn" onclick={() => (editing = true)}><Pencil size={15} /> {t.edit}</button>
		<button type="button" class="m-btn icon danger" onclick={remove} aria-label={t.delete} title={t.delete}><Trash size={16} /></button>
	</div>
</header>

{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}

{#if editing}
	<section class="m-card edit">
		{#key p._id}
			<ProjectForm
				{initial}
				companies={data.companies}
				topics={data.topics}
				topicCounts={data.topicCounts}
				people={data.contactNames}
				{initialMembers}
				{lang}
				submitLabel={t.save}
				onsubmit={save}
				oncancel={() => (editing = false)}
			/>
		{/key}
	</section>
{:else}
	{#if p.notes}<div class="notes"><Markdown text={p.notes} /></div>{/if}
{/if}

{#if !data.members.length && !p.me.involved}
	<p class="m-muted block">{t.no_members}</p>
{/if}
{#each teams as team (team.side)}
	{@const withMe = team.side === 'firm' && p.me.involved}
	{#if team.people.length || withMe}
		<section class="block">
			<h2>{t[TEAM_LABEL[team.side]]}</h2>
			<ul class="people">
				{#if withMe}
					<li class="me">
						<PersonPrint name={myName} src={myFace} line={p.me.role ? `${t.me} · ${p.me.role}` : t.me} />
					</li>
				{/if}
				{#each team.people as c (c._id)}
					<li>
						<PersonPrint
							href={resolve('/memento/c/[id]', { id: slugParam(c._id, contactName(c)) })}
							name={contactName(c)}
							file={primaryPhoto(c)?.file}
							line={roleOf(c)?.role ?? ''}
							muted={c.archived}
						/>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/each}

<section class="block">
	<div class="block-head">
		<h2>{t.events}</h2>
		{#if !addingEvent && data.members.length}
			<button type="button" class="m-btn" onclick={() => (addingEvent = true)}>+ {t.add_event}</button>
		{/if}
	</div>
	{#if addingEvent}
		<EventEditor
			contactNames={data.contactNames}
			companies={data.companies}
			projects={[p]}
			tagSuggestions={data.eventTags}
			tagCounts={data.eventTagCounts}
			defaultContactIds={data.members.filter((c) => !c.archived).map((c) => c._id)}
			defaultProjectId={p._id}
			{lang}
			onsaved={eventSaved}
			oncancel={() => (addingEvent = false)}
		/>
	{/if}
	{#if events.length}
		<ul class="events">
			{#each events as ev (ev._id)}
				<li data-type={ev.type}>
					<span class="m-dot" aria-hidden="true"></span>
					<span class="when">{formatFuzzy(ev.date, lang) || t.no_date}</span>
					<a class="ev-title" href={resolve('/memento/events/[id]', { id: ev._id })}>{ev.title}</a>
					<span class="m-muted">{enumLabel(t, 'ev_', ev.type)}</span>
					<span class="who">
						{#each ev.contactIds as id (id)}
							<a class="m-link" href={resolve('/memento/c/[id]', { id: slugParam(id, nameById.get(id)) })}>{nameById.get(id) ?? '?'}</a>
						{/each}
					</span>
				</li>
			{/each}
		</ul>
	{:else if !addingEvent}
		<p class="m-muted">{t.no_events_hint}</p>
	{/if}
</section>

<style>
	.head {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		align-items: flex-start;
	}
	.title {
		min-width: 0;
	}
	/* The client sits above the project name, like a letterhead. */
	.client {
		font-family: var(--m-serif);
		font-size: 1.05rem;
		color: var(--color-text-secondary);
		text-decoration: none;
	}
	.client:hover {
		color: var(--color-primary);
	}
	.head h1 {
		margin: 0.1rem 0 0.25rem;
	}
	.head p {
		margin: 0.3rem 0;
	}
	.aliases {
		font-family: var(--m-serif);
		font-style: italic;
		color: var(--color-text-secondary);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 1rem;
		color: var(--color-text-secondary);
	}
	.topics {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.topics .m-tag {
		text-decoration: none;
	}
	.actions {
		display: flex;
		gap: 0.4rem;
		flex: 0 0 auto;
	}
	.edit {
		margin-top: 1.25rem;
	}
	/* Me among the team: the same print, with my side of it marked. */
	.people .me :global(.print) {
		box-shadow:
			inset 0 3px 0 var(--color-primary),
			var(--shadow-sm);
	}
	.notes {
		max-width: 65ch;
		line-height: 1.55;
		margin: 1rem 0 0;
	}
	.block {
		margin-top: 2.25rem;
	}
	.block h2 {
		font-size: 1.35rem;
		margin: 0 0 0.9rem;
	}
	.block-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 1.25rem 1rem;
	}
	.events {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.events li {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		align-items: baseline;
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.events li .m-dot {
		align-self: center;
	}
	.when {
		color: var(--color-text-secondary);
		font-size: 0.88rem;
		min-width: 8rem;
	}
	.who {
		display: inline-flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.ev-title {
		font-weight: 600;
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.ev-title:hover {
		color: var(--color-primary);
		text-decoration: underline;
	}
</style>
