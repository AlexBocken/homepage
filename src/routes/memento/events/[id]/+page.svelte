<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import Markdown from '#lib/components/memento/Markdown.svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PersonPrint from '#lib/components/memento/PersonPrint.svelte';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import EventEditor from '#lib/components/memento/EventEditor.svelte';
	import FollowUpList from '#lib/components/memento/FollowUpList.svelte';
	import FollowUpForm from '#lib/components/memento/FollowUpForm.svelte';
	import FaceTagger from '#lib/components/memento/FaceTagger.svelte';
	import type { PickItem } from '#lib/components/memento/EntityPicker.svelte';
	import ScanFace from '@lucide/svelte/icons/scan-face';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import { confirm } from '#lib/js/confirmDialog.svelte.ts';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { contactName, currentJobs, photoUrl, primaryPhoto, tagStyle } from '#lib/memento/types.ts';
	import Camera from '@lucide/svelte/icons/camera';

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
	let addingFollowUp = $state(false);
	let errorMsg = $state('');

	function jobLine(c: (typeof data.people)[number]) {
		const job = currentJobs(c)[0];
		if (!job) return '';
		const co = companyById.get(job.companyId)?.name ?? '';
		return job.role && co ? `${job.role} ${t.works_as} ${co}` : job.role || co;
	}

	// Photos: several at a time, uploaded one by one.
	let uploading = $state(0);
	async function addPhotos(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		errorMsg = '';
		for (const file of files) {
			uploading++;
			try {
				const body = new FormData();
				body.set('image', file);
				const res = await fetch(`/api/memento/events/${ev._id}/photos`, { method: 'POST', body });
				if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? t.error_generic);
			} catch (err) {
				errorMsg = err instanceof Error ? err.message : t.error_generic;
			} finally {
				uploading--;
			}
		}
		await refreshAll();
	}
	// Faces: crop one out of a photo onto a person (the event's people first).
	let tagging = $state<string | null>(null);
	let faceMsg = $state('');
	const faceItems = $derived.by((): PickItem[] => {
		const here = new Set(ev.contactIds);
		const all = data.contactNames.filter((c) => !c.archived);
		const item = (c: (typeof all)[number]): PickItem => ({ id: c._id, label: c.name, photo: c.photo ?? null });
		return [...all.filter((c) => here.has(c._id)).map(item), ...all.filter((c) => !here.has(c._id)).map(item)];
	});
	async function saveFace(contactId: string, box: { x: number; y: number; w: number; h: number }, primary: boolean) {
		await api(`/events/${ev._id}/photos/${encodeURIComponent(tagging!)}/face`, 'POST', { contactId, box, primary });
		const who = data.contactNames.find((c) => c._id === contactId)?.name ?? '';
		tagging = null;
		faceMsg = t.face_done.replace('{name}', who);
		await refreshAll();
	}

	async function removePhoto(file: string) {
		if (!(await confirm(t.confirm_delete_photo, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		try {
			await api(`/events/${ev._id}/photos/${encodeURIComponent(file)}`, 'DELETE');
			await refreshAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		}
	}

	async function saved() {
		editing = false;
		await refreshAll();
	}

	async function remove() {
		if (!(await confirm(t.confirm_delete_event, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		try {
			await api(`/events/${ev._id}`, 'DELETE');
			await goto(resolve('/memento/events'), { refreshAll: true });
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
						<a class="m-link" href={resolve('/memento/companies/[id]', { id: slugParam(company._id, company.name) })}><CompanyMark {company} />{company.name}</a>
					</dd>
				</div>
			{/if}
			{#if project}
				<div>
					<dt>{t.project}</dt>
					<dd>
						<a class="m-link" href={resolve('/memento/projects/[id]', { id: slugParam(project._id, project.name) })}>{project.name}</a>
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
	{#if ev.description}<div class="description"><Markdown text={ev.description} /></div>{/if}
{/if}

<section class="block">
	<div class="block-head">
		<h2>{t.followups}</h2>
		{#if !addingFollowUp}<button type="button" class="m-btn" onclick={() => (addingFollowUp = true)}>+ {t.add_followup}</button>{/if}
	</div>
	{#if addingFollowUp}
		<FollowUpForm
			people={data.contactNames}
			defaultContactIds={ev.contactIds}
			eventId={ev._id}
			{lang}
			onsaved={() => ((addingFollowUp = false), refreshAll())}
			oncancel={() => (addingFollowUp = false)}
		/>
	{/if}
	{#if data.followUps.length}
		<FollowUpList items={data.followUps} people={data.contactNames} {lang} />
	{:else if !addingFollowUp}
		<p class="m-muted">{t.followups_empty}</p>
	{/if}
</section>

<section class="block">
	<div class="block-head">
		<h2>{t.event_photos}</h2>
		<label class="m-btn upload">
			<Camera size={15} />
			{uploading ? t.uploading : t.add_photos}
			<input id="event-photo-input" class="file" type="file" accept="image/*" multiple disabled={uploading > 0} onchange={addPhotos} />
		</label>
	</div>
	{#if ev.photos.length}
		<ul class="gallery">
			{#each ev.photos as ph (ph.file)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the photo endpoint, not a page -->
					<a href={photoUrl(ph.file)} target="_blank" rel="noopener"><img src={photoUrl(ph.file, true)} alt={ph.caption || ev.title} loading="lazy" /></a>
					<button type="button" class="m-btn icon face" aria-label={t.face_title} title={t.face_title} onclick={() => ((faceMsg = ''), (tagging = ph.file))}>
						<ScanFace size={15} />
					</button>
					<button type="button" class="m-btn icon danger del" aria-label="{t.delete} {t.event_photos}" onclick={() => removePhoto(ph.file)}>×</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="m-muted">{t.no_event_photos}</p>
	{/if}
	{#if faceMsg}<p class="m-muted" role="status">{faceMsg}</p>{/if}
	{#if tagging}
		<FaceTagger src={photoUrl(tagging)} items={faceItems} {lang} onsave={saveFace} onclose={() => (tagging = null)} />
	{/if}
</section>

<section class="block">
	<h2>{t.participants}</h2>
	<ul class="people">
		{#each people as c (c._id)}
			<li>
				<PersonPrint
					href={resolve('/memento/c/[id]', { id: slugParam(c._id, contactName(c)) })}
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
	.block-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.upload {
		cursor: pointer;
	}
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.upload:has(.file:focus-visible) {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.gallery {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 0.75rem;
	}
	.gallery li {
		position: relative;
	}
	.gallery img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
	}
	.gallery .face {
		position: absolute;
		top: 0.3rem;
		left: 0.3rem;
		background: var(--color-surface);
		opacity: 0.9;
	}
	.gallery .del {
		position: absolute;
		top: 0.3rem;
		right: 0.3rem;
		background: var(--color-surface);
		opacity: 0.9;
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
