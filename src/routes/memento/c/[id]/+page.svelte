<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import Markdown from '#lib/components/memento/Markdown.svelte';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/memento/Avatar.svelte';
	import Closeness from '#lib/components/memento/Closeness.svelte';
	import EventEditor from '#lib/components/memento/EventEditor.svelte';
	import ReportingLines from '#lib/components/memento/ReportingLines.svelte';
	import ReconnectActions from '#lib/components/memento/ReconnectActions.svelte';
	import FollowUpList from '#lib/components/memento/FollowUpList.svelte';
	import NewsList from '#lib/components/memento/NewsList.svelte';
	import FollowUpForm from '#lib/components/memento/FollowUpForm.svelte';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import Star from '@lucide/svelte/icons/star';
	import Camera from '@lucide/svelte/icons/camera';
	import Download from '@lucide/svelte/icons/download';
	import { confirm } from '#lib/js/confirmDialog.svelte.ts';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { compareFuzzyDesc, formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { contactName, isOverdue, photoUrl, primaryPhoto, tagStyle, type EventDTO } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const c = $derived(data.contact);
	const name = $derived(contactName(c));
	const primary = $derived(primaryPhoto(c));
	const companyById = $derived(new Map(data.companies.map((co) => [co._id, co])));
	const appearance = $derived(
		[
			[t.age_range, enumLabel(t, 'age_', c.appearance.ageRange)],
			[t.height, enumLabel(t, 'h_', c.appearance.height)],
			[t.build, enumLabel(t, 'b_', c.appearance.build)],
			[t.hair, c.appearance.hair],
			[t.eyes, c.appearance.eyes],
			[t.glasses, enumLabel(t, 'gl_', c.appearance.glasses)],
			[t.facial_hair, c.appearance.facialHair]
		].filter(([, v]) => v)
	);
	const nameById = $derived(new Map(data.contactNames.map((x) => [x._id, x.name])));
	const attrById = $derived(new Map(data.attributes.map((a) => [a._id, a])));
	const projectById = $derived(new Map(data.projects.map((p) => [p._id, p])));
	// This person's projects, newest period first.
	const projectRows = $derived(
		c.projects
			.map((r) => ({ ...r, p: projectById.get(r.projectId) }))
			.filter((r) => r.p)
			.sort((a, b) => compareFuzzyDesc(a.p!.period, b.p!.period))
	);
	const current = $derived(c.employment.filter((e) => !e.ended));
	const former = $derived(c.employment.filter((e) => e.ended));
	const dated = $derived(data.events.filter((e) => e.date).sort((a, b) => compareFuzzyDesc(a.date, b.date)));
	const undated = $derived(data.events.filter((e) => !e.date));
	const recent = $derived(dated.slice(0, 3));
	// Dated events grouped by year (newest first) for the timeline.
	const years = $derived.by(() => {
		const groups: { year: string; events: EventDTO[] }[] = [];
		for (const ev of dated) {
			const y = ev.date!.end.slice(0, 4);
			if (groups.at(-1)?.year !== y) groups.push({ year: y, events: [] });
			groups.at(-1)!.events.push(ev);
		}
		return groups;
	});

	// Reconnect: closeness sets the default interval, the contact may override it.
	const overdue = $derived(isOverdue(c, new Date(), data.settings));
	const metLine = $derived(
		[formatFuzzy(c.met.date, lang), c.met.place, c.met.occasion].filter(Boolean)
	);

	let editing = $state<EventDTO | 'new' | null>(null);
	let addingFollowUp = $state(false);
	let uploading = $state(false);
	let errorMsg = $state('');

	const lastLabel = $derived(
		c.lastContactAt ? formatFuzzy({ precision: 'day', start: c.lastContactAt, end: c.lastContactAt }, lang) : t.never
	);

	async function run(fn: () => Promise<unknown>) {
		errorMsg = '';
		try {
			await fn();
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}

	async function removeContact() {
		if (!(await confirm(t.confirm_delete_contact, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		try {
			await api(`/contacts/${c._id}`, 'DELETE');
			await goto(resolve('/memento'), { refreshAll: true });
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}

	async function upload(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		if (!files.length) return;
		uploading = true;
		await run(async () => {
			for (const file of files) {
				const fd = new FormData();
				fd.append('image', file);
				await api(`/contacts/${c._id}/photos`, 'POST', fd);
			}
		});
		uploading = false;
	}

	async function removePhoto(file: string) {
		if (!(await confirm(t.confirm_delete_photo, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		await run(() => api(`/contacts/${c._id}/photos/${encodeURIComponent(file)}`, 'DELETE'));
	}

	async function removeEvent(ev: EventDTO) {
		if (!(await confirm(t.confirm_delete_event, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		await run(() => api(`/events/${ev._id}`, 'DELETE'));
	}

	async function eventSaved() {
		editing = null;
		await refreshAll();
	}

	const channelHref = (kind: string, value: string) =>
		kind === 'email' ? `mailto:${value}` : kind === 'phone' ? `tel:${value.replace(/\s+/g, '')}` : kind === 'url' && /^https?:\/\//.test(value) ? value : null;
	const customValue = (v: string | string[]) => (Array.isArray(v) ? v.join(', ') : v);
	// Recent news about them (by name first) or their companies, with talking points for them.
	const talking = $derived(
		[...data.news]
			.sort(
				(a, b) =>
					Number(b.mentionedContactIds.includes(c._id)) - Number(a.mentionedContactIds.includes(c._id)) ||
					(b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
			)
			.slice(0, 5)
	);
	// From the latest read report per company: their talking point, and where the report names them.
	const reportNotes = $derived(
		data.reports
			.filter((r, i, a) => a.findIndex((x) => x.companyId === r.companyId) === i)
			.map((r) => ({
				r,
				point: r.talkingPoints.find((p) => p.contactId === c._id)?.text ?? '',
				named: r.facts.find((f) => f.kind === 'leadership' && f.contactId === c._id) ?? null
			}))
			.filter((x) => x.point || x.named)
	);
	const reportHref = (r: (typeof data.reports)[number], page: number) => `${r.hasFile ? `/api/memento/reports/${r._id}/pdf` : r.url}#page=${page}`;
</script>

<svelte:head><title>{name} · Memento</title></svelte:head>

<header class="hero">
	<figure class="hero-print">
		{#if primary}
			<img src={photoUrl(primary.file)} alt={name} />
		{:else}
			<Avatar {name} size={0} shape="square" />
		{/if}
		{#if c.appearance.recogniseBy}
			<figcaption>{c.appearance.recogniseBy}</figcaption>
		{/if}
	</figure>
	<div class="hero-text">
		<h1>{name}</h1>
		{#if c.pronunciation}<p class="pron">{c.pronunciation}</p>{/if}
		{#each current as job, i (i)}
			<p class="job">
				{job.role}{job.role ? ` ${t.works_as} ` : ''}<a class="m-link" href={resolve('/memento/companies/[id]', { id: slugParam(job.companyId, companyById.get(job.companyId)?.name) })}
					><CompanyMark company={companyById.get(job.companyId)} />{companyById.get(job.companyId)?.name ?? ''}</a
				>
			</p>
		{/each}
		{#if c.tags.length || c.archived || c.stub}
			<div class="tags">
				{#if c.stub}<span class="m-tag">{t.stub}</span>{/if}
				{#if c.archived}<span class="m-tag">{t.archived}</span>{/if}
				{#each c.tags as tg (tg)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string -->
					<a class="m-tag hued" style={tagStyle(tg)} href={resolve('/memento') + `?q=${encodeURIComponent('#' + tg)}`}>{tg}</a>
				{/each}
			</div>
		{/if}
		<div class="hero-actions">
			<a class="m-btn" href={resolve('/memento/c/[id]/edit', { id: slugParam(c._id, name) })}><Pencil size={15} /> {t.edit}</a>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a file download, not a page -->
			<a class="m-btn icon" href="/api/memento/contacts/{c._id}/vcard" download aria-label={t.vcard_download} title={t.vcard_download}><Download size={16} /></a>
			<button type="button" class="m-btn danger icon" onclick={removeContact} aria-label={t.delete} title={t.delete}><Trash size={16} /></button>
		</div>
	</div>
</header>

{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
{#if page.url.searchParams.has('already')}<p class="already" role="status">{t.already_exists}</p>{/if}
{#if page.url.searchParams.has('nophoto')}<p class="already" role="status">{t.quick_photo_failed}</p>{/if}

<section class="index-card" aria-label={t.cheat_sheet}>
	<h2>{t.cheat_sheet}</h2>
	<dl>
		{#if metLine.length || c.met.introducedBy}
			<div class="row">
				<dt>{t.how_we_met}</dt>
				<dd>
					{metLine.join(', ')}{#if c.met.introducedBy && nameById.has(c.met.introducedBy)}{metLine.length ? ', ' : ''}{t.via}
						<a class="m-link" href={resolve('/memento/c/[id]', { id: slugParam(c.met.introducedBy, nameById.get(c.met.introducedBy)) })}>{nameById.get(c.met.introducedBy)}</a>{/if}
				</dd>
			</div>
		{/if}
		<div class="row">
			<dt>{t.last_contact}</dt>
			<dd>
				{lastLabel}
				{#if overdue}<span class="overdue">{t.time_to_reconnect}</span>{/if}
				{#if c.nudge.snoozedUntil && c.nudge.snoozedUntil >= new Date().toISOString().slice(0, 10)}
					<span class="m-muted snoozed">{t.snoozed_until} {formatFuzzy({ precision: 'day', start: c.nudge.snoozedUntil, end: c.nudge.snoozedUntil }, lang)}</span>
				{/if}
				{#if overdue || c.nudge.snoozedUntil}
					<div class="reconnect"><ReconnectActions contactId={c._id} {lang} snoozedUntil={c.nudge.snoozedUntil} /></div>
				{/if}
			</dd>
		</div>
		{#if c.relationshipType || c.status}
			<div class="row">
				<dt>{t.relationship}</dt>
				<dd>{[enumLabel(t, 'rel_', c.relationshipType), enumLabel(t, 'status_', c.status)].filter(Boolean).join(', ')}</dd>
			</div>
		{/if}
		{#if projectRows.length}
			<div class="row">
				<dt>{t.projects}</dt>
				<dd>
					<ul class="plain projects">
						{#each projectRows as r, i (i)}
							{@const client = r.p!.clientId ? companyById.get(r.p!.clientId) : null}
							<li>
								<a class="m-link" href={resolve('/memento/projects/[id]', { id: slugParam(r.projectId, r.p!.name) })}>{r.p!.name}</a>
								{#if client}<span>{t.for_client} <CompanyMark company={client} />{client.name}</span>{/if}
								{#if r.role}<span class="m-muted">{r.role}</span>{/if}
								{#if r.p!.period}<span class="m-muted">{formatFuzzy(r.p!.period, lang)}</span>{/if}
								{#each r.p!.topics as tp (tp)}
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string -->
									<a class="m-tag hued" style={tagStyle(tp)} href={resolve('/memento') + `?q=${encodeURIComponent('topic:' + tp)}`}>{tp}</a>
								{/each}
							</li>
						{/each}
					</ul>
				</dd>
			</div>
		{/if}
		{#if c.closeness}
			<div class="row">
				<dt>{t.closeness}</dt>
				<dd><Closeness value={c.closeness} label="{t.closeness} {c.closeness}/5" /></dd>
			</div>
		{/if}
		{#if recent.length}
			<div class="row">
				<dt>{t.recent_events}</dt>
				<dd>
					<ul class="plain">
						{#each recent as ev (ev._id)}
							<li data-type={ev.type}>
								<span class="m-dot"></span>
								<a class="ev-title" href={resolve('/memento/events/[id]', { id: ev._id })}>{ev.title}</a>
								<span class="m-muted">{formatFuzzy(ev.date, lang)}</span>
							</li>
						{/each}
					</ul>
				</dd>
			</div>
		{/if}
		{#if c.notes}
			<div class="row">
				<dt>{t.notes}</dt>
				<dd class="notes-preview"><Markdown text={c.notes.length > 400 ? c.notes.slice(0, 400) + '…' : c.notes} /></dd>
			</div>
		{/if}
	</dl>
</section>

{#if talking.length || reportNotes.length}
	<section class="block">
		<h2>{t.talking_points}</h2>
		{#if reportNotes.length}
			<ul class="report-notes">
				{#each reportNotes as { r, point, named } (r._id)}
					{@const co = companyById.get(r.companyId)}
					<li>
						<span class="rn-head">
							{#if co}<a href={resolve('/memento/companies/[id]', { id: slugParam(co._id, co.name) })}><CompanyMark company={co} />{co.name}</a>{/if}
							<span class="m-muted">{t.report_from.replace('{kind}', enumLabel(t, 'rk_', r.kind)).replace('{year}', String(r.year))}</span>
							{#if named}
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the report PDF -->
								<a class="m-muted" href={reportHref(r, named.page)} target="_blank" rel="noopener noreferrer">{named.role ? `${named.role}, ` : ''}{t.report_named.replace('{n}', String(named.page))}</a>
							{/if}
						</span>
						{#if point}<span class="rn-point">{point}</span>{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if talking.length}
			<NewsList items={talking} people={data.contactNames} companies={data.companies} {lang} showCompany forContact={c._id} />
		{/if}
	</section>
{/if}

<section class="block">
	<div class="section-head">
		<h2>{t.followups}</h2>
		{#if !addingFollowUp}<button type="button" class="m-btn" onclick={() => (addingFollowUp = true)}>+ {t.add_followup}</button>{/if}
	</div>
	{#if addingFollowUp}
		<FollowUpForm people={data.contactNames} defaultContactIds={[c._id]} {lang} onsaved={() => ((addingFollowUp = false), refreshAll())} oncancel={() => (addingFollowUp = false)} />
	{/if}
	{#if data.followUps.length}
		<FollowUpList items={data.followUps} people={data.contactNames} {lang} />
	{:else if !addingFollowUp}
		<p class="m-muted">{t.followups_empty}</p>
	{/if}
</section>

{#if data.connections.length}
	<section class="block">
		<h2>{t.connections}</h2>
		<ul class="connections">
			{#each data.connections as x (x.person._id)}
				<li>
					<a class={['conn', { stub: x.person.stub }]} href={resolve('/memento/c/[id]', { id: slugParam(x.person._id, x.person.name) })}>
						<Avatar file={x.person.photo} name={x.person.name} size={28} />
						<span class="conn-text">
							<span class="conn-name">{x.person.name}</span>
							<span class="conn-kind">{enumLabel(t, 'lk_', x.kind)}{x.note ? ` · ${x.note}` : ''}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.org.length}
	<section class="block">
		<h2>{t.reporting}</h2>
		<ReportingLines views={data.org} self={{ name, photo: primary?.file ?? null }} companies={data.companies} {lang} />
	</section>
{/if}

<section class="block">
	<div class="section-head">
		<h2>{t.timeline}</h2>
		{#if editing !== 'new'}
			<button type="button" class="m-btn primary" onclick={() => (editing = 'new')}>+ {t.add_event}</button>
		{/if}
	</div>
	{#if editing === 'new'}
		<EventEditor
			contactNames={data.contactNames}
			companies={data.companies}
			projects={data.projects}
			tagSuggestions={data.eventTags}
			tagCounts={data.eventTagCounts}
			defaultContactIds={[c._id]}
			{lang}
			onsaved={eventSaved}
			oncancel={() => (editing = null)}
		/>
	{/if}
	{#if !data.events.length && editing !== 'new'}
		<p class="m-muted">{t.no_events_hint}</p>
	{/if}
	{#snippet eventItem(ev: EventDTO)}
		{#if editing !== 'new' && editing?._id === ev._id}
			<EventEditor
				event={ev}
				contactNames={data.contactNames}
				companies={data.companies}
				projects={data.projects}
				tagSuggestions={data.eventTags}
				tagCounts={data.eventTagCounts}
				{lang}
				onsaved={eventSaved}
				oncancel={() => (editing = null)}
			/>
		{:else}
			<article class="event" data-type={ev.type}>
				<span class="node m-dot" aria-hidden="true"></span>
				<div class="event-body">
					<div class="event-head">
						<h3><a class="ev-title" href={resolve('/memento/events/[id]', { id: ev._id })}>{ev.title}</a></h3>
						<div class="event-actions">
							<button type="button" class="m-btn icon" aria-label="{t.edit} {ev.title}" onclick={() => (editing = ev)}><Pencil size={14} /></button>
							<button type="button" class="m-btn icon danger" aria-label="{t.delete} {ev.title}" onclick={() => removeEvent(ev)}><Trash size={14} /></button>
						</div>
					</div>
					<p class="meta">
						<span class="type">{enumLabel(t, 'ev_', ev.type)}</span>
						{#if ev.date}<span>{formatFuzzy(ev.date, lang)}</span>{/if}
						{#if ev.location}<span>{ev.location}</span>{/if}
						{#if ev.companyId && companyById.has(ev.companyId)}
							<a class="m-link" href={resolve('/memento/companies/[id]', { id: slugParam(ev.companyId, companyById.get(ev.companyId)?.name) })}
								><CompanyMark company={companyById.get(ev.companyId)} />{companyById.get(ev.companyId)?.name}</a
							>
						{/if}
					</p>
					{#if ev.contactIds.length > 1}
						<p class="with">
							<span class="m-muted">{t.with}</span>
							{#each ev.contactIds.filter((id) => id !== c._id) as id (id)}
								<a class="m-link" href={resolve('/memento/c/[id]', { id: slugParam(id, nameById.get(id)) })}>{nameById.get(id) ?? '?'}</a>
							{/each}
						</p>
					{/if}
					{#if ev.description}<Markdown class="desc" text={ev.description} />{/if}
				</div>
			</article>
		{/if}
	{/snippet}
	{#each years as y (y.year)}
		<div class="year">
			<h3 class="year-label">{y.year}</h3>
			<ol class="timeline">
				{#each y.events as ev (ev._id)}<li>{@render eventItem(ev)}</li>{/each}
			</ol>
		</div>
	{/each}
	{#if undated.length}
		<div class="year">
			<h3 class="year-label undated">{t.undated}</h3>
			<ol class="timeline">
				{#each undated as ev (ev._id)}<li>{@render eventItem(ev)}</li>{/each}
			</ol>
		</div>
	{/if}
</section>

<section class="block">
	<div class="section-head">
		<h2>{t.photos}</h2>
		<label class="m-btn upload">
			<Camera size={15} />
			{uploading ? t.uploading : t.add_photo}
			<input type="file" accept="image/*,.heic,.heif" multiple onchange={upload} disabled={uploading} class="sr-only" />
		</label>
	</div>
	{#if c.photos.length}
		<ul class="strip">
			{#each c.photos as p (p.file)}
				<li class={{ primary: p.isPrimary }}>
					<img src={photoUrl(p.file, true)} alt={p.caption || name} loading="lazy" />
					<div class="photo-actions">
						{#if p.isPrimary}
							<span class="primary-label"><Star size={12} /> {t.primary}</span>
						{:else}
							<button
								type="button"
								class="m-btn icon"
								title={t.set_primary}
								aria-label={t.set_primary}
								onclick={() => run(() => api(`/contacts/${c._id}/photos/${encodeURIComponent(p.file)}`, 'PATCH', { isPrimary: true }))}
								><Star size={14} /></button
							>
						{/if}
						<button type="button" class="m-btn icon danger" title={t.delete} aria-label={t.delete} onclick={() => removePhoto(p.file)}
							><Trash size={14} /></button
						>
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="m-muted">{t.no_photos_hint}</p>
	{/if}
</section>

<section class="block">
	<h2>{t.details}</h2>
	<dl class="details">
		{#if former.length}
			<div class="row">
				<dt>{t.previously}</dt>
				<dd>
					<ul class="plain">
						{#each former as job, i (i)}
							<li>
								{job.role}{job.role ? ` ${t.works_as} ` : ''}<a class="m-link" href={resolve('/memento/companies/[id]', { id: slugParam(job.companyId, companyById.get(job.companyId)?.name) })}
									><CompanyMark company={companyById.get(job.companyId)} />{companyById.get(job.companyId)?.name ?? ''}</a
								>
								{#if job.from || job.to}<span class="m-muted">({formatFuzzy(job.from, lang)} – {formatFuzzy(job.to, lang)})</span>{/if}
							</li>
						{/each}
					</ul>
				</dd>
			</div>
		{/if}
		{#if c.aliases.length}<div class="row"><dt>{t.aliases}</dt><dd>{c.aliases.join(', ')}</dd></div>{/if}
		{#if c.location.city || c.location.country}
			<div class="row"><dt>{t.location}</dt><dd>{[c.location.city, c.location.country].filter(Boolean).join(', ')}</dd></div>
		{/if}
		{#if c.nationality.length}<div class="row"><dt>{t.nationality}</dt><dd>{c.nationality.join(', ')}</dd></div>{/if}
		{#if c.languages.length}<div class="row"><dt>{t.languages}</dt><dd>{c.languages.join(', ')}</dd></div>{/if}
		{#each appearance as [label, value] (label)}
			<div class="row"><dt>{label}</dt><dd>{value}</dd></div>
		{/each}
		{#each c.channels as ch, i (i)}
			{@const href = channelHref(ch.kind, ch.value)}
			<div class="row">
				<dt>{ch.label || enumLabel(t, 'ch_', ch.kind)}</dt>
				<dd>
					{#if href}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external mailto:/tel:/https link -->
						<a class="m-link" {href} rel="noopener noreferrer">{ch.value}</a>
					{:else}{ch.value}{/if}
				</dd>
			</div>
		{/each}
		{#if c.linkedinUrl}
			<div class="row">
				<dt>LinkedIn</dt>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external LinkedIn URL -->
				<dd><a class="m-link" href={c.linkedinUrl} rel="noopener noreferrer" target="_blank">{c.linkedinUrl.replace('https://www.', '')}</a></dd>
			</div>
		{/if}
		{#each c.dates as d, i (i)}
			<div class="row"><dt>{d.label || enumLabel(t, 'dk_', d.kind)}</dt><dd>{d.day}.{d.month}.{d.year ?? ''}</dd></div>
		{/each}
		{#each c.custom as cv (cv.defId)}
			{#if attrById.has(cv.defId)}
				<div class="row"><dt>{attrById.get(cv.defId)?.label}</dt><dd>{customValue(cv.value)}</dd></div>
			{/if}
		{/each}
		{#if c.notes}
			<div class="row"><dt>{t.notes}</dt><dd class="notes"><Markdown text={c.notes} /></dd></div>
		{/if}
	</dl>
</section>

<style>
	.report-notes {
		list-style: none;
		margin: 0 0 0.5rem;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.report-notes li {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding-left: 0.9rem;
		border-left: 3px solid var(--color-border);
	}
	.rn-head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		align-items: baseline;
		font-size: 0.82rem;
	}
	.rn-head a:first-child {
		color: var(--color-text-primary);
		font-weight: 600;
		text-decoration: none;
	}
	.rn-point {
		font-family: var(--m-serif);
		font-style: italic;
	}
	/* Hero: the one tilted print, captioned with how to recognise them. */
	.hero {
		display: grid;
		grid-template-columns: 15rem 1fr;
		gap: 2.25rem;
		align-items: center;
		margin: 0.5rem 0 2.25rem;
	}
	.hero-print {
		margin: 0;
		padding: 0.65rem 0.65rem 0.4rem;
		background: var(--color-surface);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-md);
		rotate: -1.75deg;
	}
	.hero-print img,
	.hero-print :global(.avatar) {
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 2px;
	}
	/* A photo is a block; initials keep the avatar's own centring (flex). */
	.hero-print img {
		display: block;
	}
	.hero-print :global(.avatar.initials) {
		display: flex;
	}
	.hero-print figcaption {
		font-family: var(--m-serif);
		font-style: italic;
		font-size: 1rem;
		line-height: 1.35;
		color: var(--color-text-tertiary);
		padding: 0.6rem 0.2rem 0.35rem;
	}
	.hero-print:not(:has(figcaption)) {
		padding-bottom: 2.2rem;
	}
	.hero-text {
		min-width: 0;
	}
	.hero-text h1 {
		margin: 0 0 0.35rem;
		overflow-wrap: anywhere;
	}
	.hero-text p {
		margin: 0.2rem 0;
	}
	.pron {
		color: var(--color-text-secondary);
		font-family: var(--m-serif);
		font-style: italic;
	}
	.job {
		font-size: 1.1rem;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-top: 0.75rem;
	}
	.tags a {
		text-decoration: none;
	}
	.hero-actions {
		display: flex;
		gap: 0.4rem;
		margin-top: 1.1rem;
	}

	/* Cheat sheet as an index card: a red header rule, one ruled line per fact. */
	.projects li {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem 0.6rem;
		align-items: baseline;
	}
	.projects li + li {
		margin-top: 0.3rem;
	}
	.projects .m-tag {
		text-decoration: none;
	}
	.index-card {
		background: var(--color-surface);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		padding: 0.9rem 1.25rem 0.5rem;
		border-top: 3px solid var(--m-card-rule);
	}
	.index-card h2 {
		font-size: 1.2rem;
		margin: 0 0 0.25rem;
	}
	dl {
		margin: 0;
	}
	.row {
		display: grid;
		grid-template-columns: 9rem 1fr;
		gap: 1rem;
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.row:last-child {
		border-bottom: none;
	}
	dt {
		color: var(--color-text-secondary);
		font-size: 0.85rem;
		padding-top: 0.1rem;
	}
	dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
		line-height: 1.5;
	}
	.already {
		margin: 0 0 1rem;
		padding-left: 0.75rem;
		border-left: 3px solid var(--color-primary);
		color: var(--color-text-secondary);
	}
	.reconnect {
		margin-top: 0.4rem;
	}
	.snoozed {
		font-size: 0.85rem;
		margin-left: 0.4rem;
	}
	.connections {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.conn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0.85rem 0.25rem 0.3rem;
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		transition: scale var(--transition-fast);
	}
	.conn:hover {
		scale: 1.03;
	}
	.conn.stub {
		background: transparent;
		box-shadow: none;
		border: 1px dashed var(--color-text-tertiary);
	}
	.conn-text {
		display: flex;
		flex-direction: column;
		line-height: 1.15;
	}
	.conn-name {
		font-size: 0.9rem;
	}
	.conn-kind {
		font-size: 0.72rem;
		color: var(--color-text-secondary);
	}
	.overdue {
		display: inline-block;
		margin-left: 0.5rem;
		padding: 0.05rem 0.55rem;
		border-radius: var(--radius-pill);
		font-size: 0.78rem;
		background: color-mix(in srgb, var(--orange) 20%, transparent);
		color: var(--color-text-primary);
		border: 1px solid color-mix(in srgb, var(--orange) 55%, transparent);
	}
	.plain {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.plain li {
		display: flex;
		gap: 0.45rem;
		align-items: baseline;
		flex-wrap: wrap;
	}

	.block {
		margin-top: 2.5rem;
	}
	.block > h2,
	.section-head h2 {
		font-size: 1.35rem;
		margin: 0 0 0.9rem;
	}
	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.9rem;
	}
	.section-head h2 {
		margin: 0;
	}

	/* Timeline: years in the margin, a rule, one coloured node per event. */
	.year {
		display: grid;
		grid-template-columns: 4.5rem 1fr;
		gap: 0 1rem;
	}
	.year-label {
		margin: 0;
		font-size: 1.4rem;
		font-variant-numeric: oldstyle-nums;
		color: var(--color-text-secondary);
		text-align: right;
		padding-top: 0.15rem;
	}
	.year-label.undated {
		font-size: 0.95rem;
		padding-top: 0.45rem;
	}
	.timeline {
		list-style: none;
		margin: 0;
		padding: 0 0 1.25rem 1.4rem;
		border-left: 2px solid var(--color-border);
		display: flex;
		flex-direction: column;
		gap: 1.1rem;
	}
	.event {
		position: relative;
	}
	.node {
		position: absolute;
		left: calc(-1.4rem - 1px - 0.4rem);
		top: 0.45rem;
		width: 0.8rem;
		height: 0.8rem;
		box-shadow: 0 0 0 3px var(--color-bg-primary);
	}
	.event-head {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		align-items: flex-start;
	}
	.event-head h3 {
		margin: 0;
		font-size: 1.1rem;
		line-height: 1.35;
	}
	.event-actions {
		display: flex;
		gap: 0.3rem;
		opacity: 0.55;
		transition: opacity var(--transition-fast);
	}
	.event:hover .event-actions,
	.event:focus-within .event-actions {
		opacity: 1;
	}
	.meta {
		margin: 0.25rem 0 0;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.9rem;
	}
	.meta .type {
		color: color-mix(in srgb, var(--m-ev) 65%, var(--color-text-primary));
		font-weight: 600;
	}
	.with {
		margin: 0.35rem 0 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		font-size: 0.9rem;
	}
	/* The description is rendered by <Markdown>, so reach into it. */
	:global(.md.desc) {
		margin: 0.5rem 0 0;
		line-height: 1.55;
		max-width: 65ch;
	}

	/* Photo strip: small prints in a row. */
	.upload {
		cursor: pointer;
	}
	/* overflow-x clips on both axes, so the strip is padded out (and pulled back
	   by a matching negative margin) to leave room for the prints' shadow and
	   the primary ring — otherwise the first print loses its left edge. */
	.strip {
		list-style: none;
		padding: 0.5rem 0.6rem 0.75rem;
		margin: -0.25rem -0.6rem 0;
		display: flex;
		gap: 1rem;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scroll-padding-inline: 0.6rem;
	}
	.strip li {
		position: relative;
		flex: 0 0 9.5rem;
		padding: 0.4rem 0.4rem 2.1rem;
		background: var(--color-surface);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		scroll-snap-align: start;
	}
	.strip li.primary {
		box-shadow:
			0 0 0 2px var(--color-primary),
			var(--shadow-sm);
	}
	.strip img {
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		display: block;
		border-radius: 2px;
	}
	.photo-actions {
		position: absolute;
		inset: auto 0.35rem 0.3rem 0.35rem;
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.primary-label {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.78rem;
		color: var(--color-primary);
	}

	.details .row {
		grid-template-columns: 11rem 1fr;
	}

	@media (max-width: 640px) {
		.hero {
			grid-template-columns: 1fr;
			gap: 1.25rem;
			justify-items: start;
		}
		.hero-print {
			width: min(13rem, 70vw);
		}
		.row,
		.details .row {
			grid-template-columns: 1fr;
			gap: 0.1rem;
		}
		.year {
			grid-template-columns: 1fr;
		}
		.year-label {
			text-align: left;
			margin-bottom: 0.5rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.event-actions {
			transition: none;
		}
	}
	.ev-title {
		font-weight: inherit;
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.ev-title:hover {
		color: var(--color-primary);
		text-decoration: underline;
	}
</style>
