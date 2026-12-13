<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Search from '@lucide/svelte/icons/search';
	import Plus from '@lucide/svelte/icons/plus';
	import FileText from '@lucide/svelte/icons/file-text';
	import Avatar from './Avatar.svelte';
	import { confirm } from '#lib/js/confirmDialog.svelte.ts';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { REPORT_KINDS, type CompanyDTO, type ReportDTO, type ReportFactDTO, type ReportKind } from '#lib/memento/types.ts';

	/**
	 * A company's annual / half-year reports: a found one waiting for "read it",
	 * one being read, and the brief of a read one — key figures, strategy,
	 * outlook, what matters for my work, the people in it, talking points.
	 * Every fact links to its page in the PDF.
	 */
	let {
		company,
		reports,
		people,
		lang
	}: {
		company: CompanyDTO;
		reports: ReportDTO[];
		people: { _id: string; name: string; photo?: string | null }[];
		lang: MementoLang;
	} = $props();

	const t = $derived(m[lang]);
	const personById = $derived(new Map(people.map((p) => [p._id, p])));

	// Progress of reports being read, polled; the page reloads when one finishes.
	let polled = $state<Record<string, ReportDTO>>({});
	const all = $derived(reports.map((r) => polled[r._id] ?? r));
	const busy = (r: ReportDTO) => r.status === 'queued' || r.status === 'reading';
	const suggested = $derived(all.filter((r) => r.status === 'suggested'));
	const active = $derived(all.filter((r) => busy(r) || r.status === 'failed'));
	const ready = $derived(all.filter((r) => r.status === 'ready'));
	let chosenId = $state<string | null>(null);
	const shown = $derived(ready.find((r) => r._id === chosenId) ?? ready[0] ?? null);

	$effect(() => {
		const reading = all.filter(busy);
		if (!reading.length) return;
		const timer = setTimeout(async () => {
			let finished = false;
			const next = { ...polled };
			for (const r of reading) {
				try {
					const fresh = await api<ReportDTO>(`/reports/${r._id}`);
					next[r._id] = fresh;
					if (!busy(fresh)) finished = true;
				} catch {
					finished = true;
				}
			}
			polled = next;
			if (finished) {
				await refreshAll();
				polled = {};
			}
		}, 3000);
		return () => clearTimeout(timer);
	});

	let errorMsg = $state('');
	let note = $state('');
	let finding = $state(false);
	let adding = $state(false);
	let addKind = $state<ReportKind>('annual');
	let addUrl = $state('');
	let addYear = $state('');
	let addFile = $state<File | null>(null);
	let sending = $state(false);

	async function act(fn: () => Promise<unknown>) {
		errorMsg = '';
		try {
			await fn();
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}

	async function find() {
		errorMsg = '';
		note = '';
		finding = true;
		try {
			const r = await api<{ searched: boolean; report: ReportDTO | null }>('/reports/find', 'POST', { companyId: company._id });
			if (!r.report) note = r.searched ? t.report_not_found : t.report_no_search;
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		} finally {
			finding = false;
		}
	}

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (!addFile && !addUrl.trim()) return;
		sending = true;
		await act(async () => {
			if (addFile) {
				const form = new FormData();
				form.set('companyId', company._id);
				form.set('kind', addKind);
				if (addYear) form.set('year', addYear);
				form.set('file', addFile);
				await api('/reports', 'POST', form);
			} else await api('/reports', 'POST', { companyId: company._id, kind: addKind, url: addUrl.trim(), year: addYear ? Number(addYear) : undefined });
			adding = false;
			addUrl = '';
			addYear = '';
			addFile = null;
		});
		sending = false;
	}

	async function remove(r: ReportDTO) {
		if (!(await confirm(t.report_delete_confirm, { confirmText: t.report_delete, destructive: true }))) return;
		await act(() => api(`/reports/${r._id}`, 'DELETE'));
	}

	const host = (u: string) => {
		try {
			return new URL(u).hostname.replace(/^www\./, '');
		} catch {
			return '';
		}
	};
	const pdfHref = (r: ReportDTO) => (r.hasFile ? `/api/memento/reports/${r._id}/pdf` : r.url);
	const pageHref = (r: ReportDTO, n: number) => `${pdfHref(r)}#page=${n}`;
	const label = (r: ReportDTO) => `${enumLabel(t, 'rk_', r.kind)} ${r.year}`;
	const when = (d: string | null) => (d ? new Date(d).toLocaleDateString(lang === 'de' ? 'de-CH' : 'en-GB', { dateStyle: 'medium' }) : '');
	const of = (r: ReportDTO, kind: ReportFactDTO['kind']) => r.facts.filter((f) => f.kind === kind);
	const LISTS = ['strategy', 'outlook', 'relevant', 'risk'] as const;
</script>

{#snippet pageLink(r: ReportDTO, n: number)}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the report PDF -->
	<a class="pg" href={pageHref(r, n)} target="_blank" rel="noopener noreferrer" title={t.report_page_title.replace('{n}', String(n))}>{t.report_page.replace('{n}', String(n))}</a>
{/snippet}

<section class="block reports">
	<div class="head">
		<h2>{t.reports}</h2>
		<div class="controls">
			<button type="button" class="m-btn" onclick={find} disabled={finding}><Search size={14} /> {finding ? t.report_finding : t.report_find}</button>
			<button type="button" class="m-btn" aria-expanded={adding} onclick={() => (adding = !adding)}><Plus size={14} /> {t.report_add}</button>
		</div>
	</div>

	{#if adding}
		<form class="add" onsubmit={add}>
			<span class="segmented" role="group" aria-label={t.report_add}>
				{#each REPORT_KINDS as k (k)}
					<button type="button" aria-pressed={addKind === k} onclick={() => (addKind = k)}>{enumLabel(t, 'rk_', k)}</button>
				{/each}
			</span>
			<div class="add-row">
				<label class="m-field grow">
					<span>{t.report_link}</span>
					<input type="url" bind:value={addUrl} placeholder="https://…" disabled={!!addFile} />
				</label>
				<span class="or">{t.report_or}</span>
				<label class="m-btn file">
					<FileText size={14} />
					{addFile ? addFile.name : t.report_upload}
					<input type="file" accept="application/pdf,.pdf" onchange={(e) => (addFile = e.currentTarget.files?.[0] ?? null)} />
				</label>
				<label class="m-field year">
					<span>{t.report_year}</span>
					<input type="number" inputmode="numeric" min="1990" max={new Date().getFullYear()} bind:value={addYear} placeholder={String(new Date().getFullYear() - 1)} />
				</label>
			</div>
			<div class="add-row">
				<button type="submit" class="m-btn primary" disabled={sending || (!addFile && !addUrl.trim())}>{t.report_add_go}</button>
				<button type="button" class="m-btn" onclick={() => (adding = false)}>{t.cancel}</button>
			</div>
		</form>
	{/if}

	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
	{#if note}<p class="m-muted">{note}</p>{/if}

	{#each suggested as r (r._id)}
		<div class="found">
			<p class="found-title">
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the found report -->
				{t.report_found.replace('{title}', '')}<a href={r.url} target="_blank" rel="noopener noreferrer">{r.title || label(r)}</a>
				<span class="m-muted">{host(r.url)}, {label(r)}</span>
			</p>
			<p class="m-hint">{t.report_found_hint}</p>
			<div class="tools">
				<button type="button" class="m-btn primary" onclick={() => act(() => api(`/reports/${r._id}`, 'PATCH', { action: 'read' }))}>{t.report_read}</button>
				<button type="button" class="m-btn" onclick={() => act(() => api(`/reports/${r._id}`, 'PATCH', { action: 'dismiss' }))}>{t.report_not_this}</button>
			</div>
		</div>
	{/each}

	{#each active as r (r._id)}
		<div class="found" aria-live="polite">
			<p class="found-title">{label(r)} <span class="m-muted">{r.title}</span></p>
			{#if busy(r)}
				{#if r.progress.total}
					<progress max={r.progress.total} value={r.progress.done}></progress>
					<p class="m-hint">{t.report_reading.replace('{done}', String(r.progress.done)).replace('{total}', String(r.progress.total))}</p>
				{:else}
					<progress></progress>
					<p class="m-hint">{t.report_queued}</p>
				{/if}
			{:else}
				<p class="m-error">{t.report_failed}</p>
				{#if r.problems.length}<ul class="problems">{#each r.problems as p (p)}<li>{p}</li>{/each}</ul>{/if}
				<div class="tools">
					<button type="button" class="m-btn" onclick={() => act(() => api(`/reports/${r._id}`, 'PATCH', { action: 'read' }))}>{t.report_retry}</button>
					<button type="button" class="m-btn danger" onclick={() => remove(r)}>{t.report_delete}</button>
				</div>
			{/if}
		</div>
	{/each}

	{#if shown}
		{@const figures = of(shown, 'figure')}
		{@const named = of(shown, 'leadership')}
		<article class="brief">
			<header class="brief-head">
				<h3>{label(shown)}</h3>
				{#if ready.length > 1}
					<span class="segmented" role="group" aria-label={t.reports}>
						{#each ready as r (r._id)}
							<button type="button" aria-pressed={r._id === shown._id} onclick={() => (chosenId = r._id)}>{r.kind === 'interim' ? `H1 ${r.year}` : r.year}</button>
						{/each}
					</span>
				{/if}
			</header>
			<p class="m-hint meta">
				{t.report_read_at.replace('{when}', when(shown.readAt)).replace('{pages}', String(shown.pages))}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the report PDF -->
				<a href={pdfHref(shown)} target="_blank" rel="noopener noreferrer">{t.report_open}</a>
			</p>
			{#if shown.summary}<p class="summary">{shown.summary}</p>{/if}

			{#if figures.length}
				<ul class="figures" aria-label={t.report_figures}>
					{#each figures as f (f.label + f.page)}
						<li>
							<span class="fig-label">{f.label}</span>
							<span class="fig-value">{f.value}</span>
							<span class="fig-foot">
								{#if f.change}<span>{f.change}</span>{/if}
								{@render pageLink(shown, f.page)}
							</span>
						</li>
					{/each}
				</ul>
			{/if}

			<div class="lists">
				{#each LISTS as k (k)}
					{@const items = of(shown, k)}
					{#if items.length}
						<div class={['list', k === 'relevant' && 'mine']}>
							<h4>{enumLabel(t, 'rf_', k)}</h4>
							<ul>
								{#each items as f, i (i)}
									<li>{f.text} {@render pageLink(shown, f.page)}</li>
								{/each}
							</ul>
						</div>
					{/if}
				{/each}
			</div>

			{#if named.length}
				<h4>{t.rf_leadership}</h4>
				<ul class="named">
					{#each named as f (f.name)}
						{@const who = f.contactId ? personById.get(f.contactId) : undefined}
						<li class={{ known: !!who }}>
							{#if who}
								<a class="who" href={resolve('/memento/c/[id]', { id: slugParam(who._id, who.name) })}><Avatar file={who.photo ?? null} name={who.name} size={22} /><span>{who.name}</span></a>
							{:else}
								<span class="who">{f.name}</span>
							{/if}
							{#if f.role}<span class="m-muted">{f.role}</span>{/if}
							{@render pageLink(shown, f.page)}
						</li>
					{/each}
				</ul>
			{/if}

			{#if shown.talkingPoints.length}
				<h4>{t.talking_points}</h4>
				<ul class="points">
					{#each shown.talkingPoints as p (p.contactId)}
						{@const who = personById.get(p.contactId)}
						<li>
							{#if who}
								<a class="who" href={resolve('/memento/c/[id]', { id: slugParam(p.contactId, who.name) })}><Avatar file={who.photo ?? null} name={who.name} size={22} /><span>{who.name}</span></a>
							{/if}
							<span class="point">{p.text}</span>
						</li>
					{/each}
				</ul>
			{/if}

			<div class="tools end">
				<button type="button" class="m-btn small" onclick={() => act(() => api(`/reports/${shown._id}`, 'PATCH', { action: 'read' }))}>{t.report_reread}</button>
				<button type="button" class="m-btn small danger" onclick={() => remove(shown)}>{t.report_delete}</button>
			</div>
		</article>
	{:else if !suggested.length && !active.length && !adding}
		<p class="m-muted">{t.report_empty}</p>
	{/if}
</section>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 0.5rem;
	}
	.head h2 {
		margin: 0;
	}
	.controls,
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		align-items: center;
	}
	.segmented {
		display: inline-flex;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-md);
		padding: 2px;
		gap: 2px;
	}
	.segmented button {
		border: none;
		background: none;
		color: var(--color-text-secondary);
		border-radius: calc(var(--radius-md) - 2px);
		padding: 0.25rem 0.65rem;
		font: inherit;
		font-size: 0.82rem;
		cursor: pointer;
	}
	.segmented button[aria-pressed='true'] {
		background: var(--color-surface);
		color: var(--color-text-primary);
		box-shadow: var(--shadow-sm);
	}
	.add {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		padding: 0.8rem 0;
		border-bottom: 1px solid var(--color-border);
		margin-bottom: 0.6rem;
	}
	.add-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: flex-end;
	}
	.grow {
		flex: 1 1 16rem;
	}
	.year {
		width: 6.5rem;
	}
	.or {
		color: var(--color-text-tertiary);
		font-size: 0.85rem;
		padding-bottom: 0.55rem;
	}
	.file {
		position: relative;
		cursor: pointer;
		max-width: 16rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.file input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}
	.file:focus-within {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.found {
		padding: 0.75rem 0.9rem;
		border-left: 3px solid var(--color-primary);
		background: var(--color-bg-secondary);
		border-radius: 0 var(--radius-md) var(--radius-md) 0;
		margin-bottom: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.found p {
		margin: 0;
	}
	.found-title {
		font-weight: 600;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.5rem;
		align-items: baseline;
	}
	.found-title .m-muted {
		font-weight: 400;
		font-size: 0.85rem;
	}
	progress {
		width: 100%;
		max-width: 24rem;
		accent-color: var(--color-primary);
	}
	.problems {
		margin: 0;
		padding-left: 1.2rem;
		font-size: 0.82rem;
		color: var(--color-text-secondary);
	}
	.brief-head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
	}
	.brief h3 {
		margin: 0;
		font-family: var(--m-serif);
		font-size: 1.25rem;
	}
	.meta {
		display: flex;
		gap: 0.75rem;
		margin: 0.2rem 0 0.6rem;
	}
	.meta a {
		color: var(--color-text-secondary);
	}
	.summary {
		font-family: var(--m-serif);
		font-size: 1.05rem;
		line-height: 1.55;
		max-width: 70ch;
		margin: 0 0 1rem;
	}
	/* The key figures: the one loud thing — numbers set large, like a report's own cover spread. */
	.figures {
		list-style: none;
		margin: 0 0 1.25rem;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
		border-top: 2px solid var(--color-text-primary);
	}
	.figures li {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding: 0.6rem 0.9rem 0.7rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.fig-label {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}
	.fig-value {
		font-family: var(--m-serif);
		font-size: clamp(1.2rem, 4.5vw, 1.6rem);
		font-weight: 600;
		line-height: 1.15;
		font-variant-numeric: lining-nums tabular-nums;
	}
	.fig-foot {
		display: flex;
		gap: 0.5rem;
		align-items: baseline;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: 0.5rem 2rem;
	}
	.brief h4 {
		margin: 0.5rem 0 0.35rem;
		font-size: 0.9rem;
		color: var(--color-text-secondary);
	}
	.list.mine h4 {
		color: var(--color-primary);
	}
	.list ul {
		margin: 0;
		padding-left: 1.1rem;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		line-height: 1.45;
	}
	.pg {
		font-size: 0.75rem;
		color: var(--color-text-tertiary);
		text-decoration: none;
		white-space: nowrap;
		border-bottom: 1px dotted currentColor;
	}
	.pg:hover {
		color: var(--color-primary);
	}
	.named,
	.points {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.named li,
	.points li {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.6rem;
		align-items: center;
		font-size: 0.9rem;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: inherit;
		text-decoration: none;
		font-weight: 600;
	}
	.named li:not(.known) .who {
		font-weight: 400;
	}
	.point {
		font-family: var(--m-serif);
		font-style: italic;
	}
	.end {
		margin-top: 1rem;
		opacity: 0.7;
	}
	.end:hover,
	.end:focus-within {
		opacity: 1;
	}
	.small {
		font-size: 0.75rem;
		padding: 0.15rem 0.6rem;
	}
</style>
