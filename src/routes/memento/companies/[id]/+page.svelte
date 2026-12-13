<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import Markdown from '#lib/components/memento/Markdown.svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PersonPrint from '#lib/components/memento/PersonPrint.svelte';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import CompanyOrgSection from '#lib/components/memento/CompanyOrgSection.svelte';
	import CompanyNews from '#lib/components/memento/CompanyNews.svelte';
	import CompanyReports from '#lib/components/memento/CompanyReports.svelte';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import { confirm } from '#lib/js/confirmDialog.svelte.ts';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { compareFuzzyDesc, formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { contactName, photoUrl, primaryPhoto, tagStyle, type CompanyMediaSlot, type ContactDTO } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);
	const co = $derived(data.company);
	const nameById = $derived(new Map(data.contactNames.map((x) => [x._id, x.name])));
	const events = $derived([...data.events].sort((a, b) => compareFuzzyDesc(a.date, b.date)));
	const projects = $derived([...data.projects].sort((a, b) => compareFuzzyDesc(a.period, b.period)));

	let editing = $state(false);
	let form = $state({ name: '', aliases: '', website: '', industry: '', location: '', notes: '', tags: '' });
	let errorMsg = $state('');
	let saving = $state(false);

	function startEdit() {
		form = {
			name: co.name,
			aliases: co.aliases.join(', '),
			website: co.website,
			industry: co.industry,
			location: co.location,
			notes: co.notes,
			tags: co.tags.join(', ')
		};
		editing = true;
	}
	const split = (s: string) =>
		s
			.split(',')
			.map((x) => x.trim())
			.filter(Boolean);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		errorMsg = '';
		try {
			await api(`/companies/${co._id}`, 'PUT', { ...form, aliases: split(form.aliases), tags: split(form.tags) });
			editing = false;
			await refreshAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}

	// Pictures: cover image, logo, and an optional logo for dark mode.
	let uploading = $state<CompanyMediaSlot | null>(null);
	const slots = $derived([
		{ slot: 'image' as const, label: t.company_image, hint: t.company_image_hint },
		{ slot: 'icon' as const, label: t.company_icon, hint: t.company_icon_hint },
		{ slot: 'iconDark' as const, label: t.company_icon_dark, hint: t.company_icon_dark_hint }
	]);
	async function upload(slot: CompanyMediaSlot, e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		const file = el.files?.[0];
		el.value = '';
		if (!file) return;
		uploading = slot;
		errorMsg = '';
		try {
			const body = new FormData();
			body.set('image', file);
			body.set('slot', slot);
			const res = await fetch(`/api/memento/companies/${co._id}/media`, { method: 'POST', body });
			if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? t.error_generic);
			await refreshAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			uploading = null;
		}
	}
	async function clearMedia(slot: CompanyMediaSlot) {
		try {
			await api(`/companies/${co._id}/media/${slot}`, 'DELETE');
			await refreshAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		}
	}

	async function remove() {
		if (!(await confirm(t.confirm_delete_company, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		try {
			await api(`/companies/${co._id}`, 'DELETE');
			await goto(resolve('/memento'), { refreshAll: true });
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		}
	}

	const roleHere = (c: ContactDTO) =>
		c.employment
			.filter((e) => e.companyId === co._id)
			.map((e) => e.role)
			.filter(Boolean)
			.join(', ');
</script>

<svelte:head><title>{co.name} · Memento</title></svelte:head>

{#snippet person(c: ContactDTO)}
	<li>
		<PersonPrint href={resolve('/memento/c/[id]', { id: slugParam(c._id, contactName(c)) })} name={contactName(c)} file={primaryPhoto(c)?.file} line={roleHere(c)} muted={c.stub} />
	</li>
{/snippet}

{#if co.image}
	<img class="cover" src={photoUrl(co.image)} alt="" />
{/if}

<header class="head">
	<div>
		<h1><CompanyMark company={co} size="1.25em" />{co.name}</h1>
		{#if co.aliases.length}<p class="m-muted">{co.aliases.join(', ')}</p>{/if}
		{#if co.industry || co.location}
			<p class="facts">
				{#if co.industry}<span>{co.industry}</span>{/if}
				{#if co.location}<span>{co.location}</span>{/if}
			</p>
		{/if}
		{#if co.website && /^https?:\/\//.test(co.website)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external website -->
			<a class="m-link" href={co.website} rel="noopener noreferrer" target="_blank">{co.website}</a>
		{/if}
	</div>
	<div class="actions">
		<button type="button" class="m-btn" onclick={startEdit}><Pencil size={15} /> {t.edit}</button>
		<button type="button" class="m-btn icon danger" onclick={remove} aria-label={t.delete} title={t.delete}><Trash size={16} /></button>
	</div>
</header>

{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}

{#if editing}
	<form class="m-card m-section" onsubmit={save}>
		<div class="m-grid">
			<label class="m-field"><span>{t.company_name}</span><input id="company-name" bind:value={form.name} required /></label>
			<label class="m-field"><span>{t.aliases}</span><input bind:value={form.aliases} placeholder={t.comma_hint} /></label>
			<label class="m-field"><span>{t.industry}</span><input bind:value={form.industry} /></label>
			<label class="m-field"><span>{t.location}</span><input bind:value={form.location} /></label>
			<label class="m-field"><span>{t.website}</span><input type="url" bind:value={form.website} /></label>
			<label class="m-field"><span>{t.tags}</span><input bind:value={form.tags} placeholder={t.comma_hint} /></label>
		</div>
		<label class="m-field gap-top"><span>{t.notes}</span><textarea bind:value={form.notes} rows="4"></textarea></label>
		<div class="media">
			{#each slots as m (m.slot)}
				{@const file = co[m.slot]}
				<div class={['slot', m.slot]}>
					<div class="preview">
						{#if file}<img src={photoUrl(file)} alt="" />{:else}<ImagePlus size={22} aria-hidden="true" />{/if}
					</div>
					<div class="slot-text">
						<span class="m-label">{m.label}</span>
						<span class="m-hint">{m.hint}</span>
						<span class="slot-actions">
							<label class="m-btn small">
								{uploading === m.slot ? t.uploading : file ? t.replace : t.upload}
								<input
									id="company-{m.slot}"
									class="file"
									type="file"
									accept={m.slot === 'image' ? 'image/*' : 'image/*,.svg'}
									disabled={!!uploading}
									onchange={(e) => upload(m.slot, e)}
								/>
							</label>
							{#if file}<button type="button" class="m-btn small danger" onclick={() => clearMedia(m.slot)}>{t.remove}</button>{/if}
						</span>
					</div>
				</div>
			{/each}
		</div>
		<div class="form-actions">
			<button type="button" class="m-btn" onclick={() => (editing = false)}>{t.cancel}</button>
			<button type="submit" class="m-btn primary" disabled={saving}>{saving ? t.saving : t.save}</button>
		</div>
	</form>
{:else if co.notes}
	<section class="block"><Markdown text={co.notes} /></section>
{/if}

{#if projects.length}
	<section class="block">
		<h2>{t.projects_for_client}</h2>
		<ul class="client-projects">
			{#each projects as p (p._id)}
				<li>
					<a class="pname" href={resolve('/memento/projects/[id]', { id: slugParam(p._id, p.name) })}>{p.name}</a>
					{#if p.period}<span class="m-muted">{formatFuzzy(p.period, lang)}</span>{/if}
					{#each p.topics as tp (tp)}<span class="m-tag hued" style={tagStyle(tp)}>{tp}</span>{/each}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<CompanyReports company={co} reports={data.reports} people={data.contactNames} {lang} />

<CompanyNews company={co} news={data.news} lastRun={data.lastRun} people={data.contactNames} {lang} />

<CompanyOrgSection company={co} people={data.current} contactNames={data.contactNames} {lang} />

<section class="block">
	<h2>{t.current_people}</h2>
	{#if data.current.length}
		<ul class="people">
			{#each data.current as c (c._id)}{@render person(c)}{/each}
		</ul>
	{:else}<p class="m-muted">—</p>{/if}
</section>

{#if data.former.length}
	<section class="block">
		<h2>{t.former_people}</h2>
		<ul class="people">
			{#each data.former as c (c._id)}{@render person(c)}{/each}
		</ul>
	</section>
{/if}

{#if events.length}
	<section class="block">
		<h2>{t.events}</h2>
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
	</section>
{/if}

<style>
	.head {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		align-items: flex-start;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
		font-size: 1.8rem;
	}
	.cover {
		display: block;
		width: 100%;
		height: clamp(8rem, 22vw, 14rem);
		object-fit: cover;
		border-radius: var(--radius-lg);
		margin-bottom: 1.25rem;
		box-shadow: var(--shadow-sm);
	}
	.media {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: 0.9rem 1.25rem;
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--color-border);
	}
	.slot {
		display: flex;
		gap: 0.75rem;
		align-items: flex-start;
	}
	.preview {
		flex: 0 0 auto;
		width: 4rem;
		height: 4rem;
		border-radius: var(--radius-md);
		display: grid;
		place-items: center;
		color: var(--color-text-tertiary);
		background: var(--color-bg-tertiary);
		overflow: hidden;
	}
	/* Each logo previews on the background it's meant for, whatever the
	   current theme — deliberately fixed, not themed. */
	.slot.icon .preview {
		background: var(--nord6);
	}
	.slot.iconDark .preview {
		background: var(--nord0);
	}
	.preview img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.slot.image .preview img {
		object-fit: cover;
	}
	.slot.icon .preview img,
	.slot.iconDark .preview img {
		padding: 0.4rem;
		box-sizing: border-box;
	}
	.slot-text {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
	}
	.slot-actions {
		display: flex;
		gap: 0.4rem;
		margin-top: 0.25rem;
	}
	.small {
		font-size: 0.8rem;
		padding: 0.25rem 0.7rem;
	}
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.m-btn:has(.file:focus-visible) {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.head p {
		margin: 0.2rem 0;
	}
	.actions {
		display: flex;
		gap: 0.4rem;
		flex: 0 0 auto;
	}
	.gap-top {
		margin-top: 0.75rem;
	}
	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	.notes {
		margin: 0;
		max-width: 65ch;
		line-height: 1.55;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 1rem;
		color: var(--color-text-secondary);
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
	.client-projects {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.client-projects li {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		align-items: baseline;
		padding: 0.55rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.pname {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 1.05rem;
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.pname:hover {
		color: var(--color-primary);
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
