<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { onDestroy } from 'svelte';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import NewsList from './NewsList.svelte';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { NEWS_WATCH, type CompanyDTO, type NewsItemDTO, type NewsWatch, type ResearchRunDTO } from '#lib/memento/types.ts';

	/** A company's news: watch setting, "research now", last run, the items. */
	let {
		company,
		news,
		lastRun,
		people,
		lang
	}: {
		company: CompanyDTO;
		news: NewsItemDTO[];
		lastRun: ResearchRunDTO | null;
		people: { _id: string; name: string; photo?: string | null }[];
		lang: MementoLang;
	} = $props();

	const t = $derived(m[lang]);
	let errorMsg = $state('');
	let polling = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const running = $derived(polling || lastRun?.status === 'running');

	async function setWatch(v: NewsWatch) {
		errorMsg = '';
		try {
			await api(`/companies/${company._id}`, 'PATCH', { newsWatch: v });
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}

	async function poll(runId: string) {
		try {
			const run = await api<ResearchRunDTO>(`/research/runs/${runId}`);
			if (run.status === 'running') {
				timer = setTimeout(() => poll(runId), 3000);
				return;
			}
		} catch {
			/* show whatever we have */
		}
		polling = false;
		await refreshAll();
	}

	async function researchNow() {
		errorMsg = '';
		polling = true;
		try {
			const { runId } = await api<{ runId: string }>('/research/run', 'POST', { companyId: company._id });
			poll(runId);
		} catch (e) {
			polling = false;
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}
	onDestroy(() => clearTimeout(timer));

	const runLine = $derived.by(() => {
		if (!lastRun || lastRun.status === 'running') return '';
		const when = new Date(lastRun.finishedAt ?? lastRun.startedAt).toLocaleString(lang === 'de' ? 'de-CH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
		if (lastRun.status === 'failed') return t.research_failed.replace('{when}', when);
		return t.research_last.replace('{when}', when).replace('{read}', String(lastRun.read)).replace('{kept}', String(lastRun.kept));
	});
</script>

<section class="block news-block">
	<div class="news-head">
		<h2>{t.news}</h2>
		<div class="controls">
			<span class="segmented" role="group" aria-label={t.news_watch}>
				{#each NEWS_WATCH as w (w)}
					<button type="button" aria-pressed={(company.newsWatch ?? 'auto') === w} title={enumLabel(t, 'nw_hint_', w)} onclick={() => setWatch(w)}>{enumLabel(t, 'nw_', w)}</button>
				{/each}
			</span>
			<button type="button" class="m-btn" onclick={researchNow} disabled={running}>
				<RefreshCw size={14} class={running ? 'spin' : ''} />
				{running ? t.research_running : t.research_now}
			</button>
		</div>
	</div>
	{#if runLine}<p class="m-muted run">{runLine}</p>{/if}
	{#if lastRun?.status !== 'running' && lastRun?.problems.length}
		<details class="problems">
			<summary>{t.research_problems.replace('{n}', String(lastRun.problems.length))}</summary>
			<ul>{#each lastRun.problems as p (p)}<li>{p}</li>{/each}</ul>
		</details>
	{/if}
	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
	{#if news.length}
		<NewsList items={news} {people} {lang} />
	{:else}
		<p class="m-muted">{t.news_empty}</p>
	{/if}
</section>

<style>
	.news-head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
	}
	.news-head h2 {
		margin: 0;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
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
	.segmented button:hover {
		color: var(--color-text-primary);
	}
	.segmented button[aria-pressed='true'] {
		background: var(--color-surface);
		color: var(--color-text-primary);
		box-shadow: var(--shadow-sm);
	}
	.run {
		margin: 0.4rem 0 0;
		font-size: 0.82rem;
	}
	.problems {
		font-size: 0.82rem;
		color: var(--color-text-secondary);
		margin-top: 0.3rem;
	}
	.problems ul {
		margin: 0.3rem 0;
		padding-left: 1.2rem;
	}
	.news-block :global(.spin) {
		animation: spin 1s linear infinite;
	}
	@keyframes spin {
		to {
			rotate: 360deg;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.news-block :global(.spin) {
			animation: none;
		}
	}
</style>
