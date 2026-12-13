<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from './Avatar.svelte';
	import CompanyMark from './CompanyMark.svelte';
	import Pin from '@lucide/svelte/icons/pin';
	import PinOff from '@lucide/svelte/icons/pin-off';
	import Check from '@lucide/svelte/icons/check';
	import X from '@lucide/svelte/icons/x';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import type { CompanyDTO, NewsItemDTO } from '#lib/memento/types.ts';

	/**
	 * News from client research: headline (to the source), outlet and date,
	 * the two-sentence summary, and talking points for the people I know.
	 * Pin keeps an item; dismiss hides it; "seen" clears the new-marker.
	 */
	let {
		items,
		people,
		companies = [],
		lang,
		showCompany = false,
		/** Only talking points for this person (on their page). */
		forContact = null
	}: {
		items: NewsItemDTO[];
		people: { _id: string; name: string; photo?: string | null }[];
		companies?: CompanyDTO[];
		lang: MementoLang;
		showCompany?: boolean;
		forContact?: string | null;
	} = $props();

	const t = $derived(m[lang]);
	const personById = $derived(new Map(people.map((p) => [p._id, p])));
	const companyById = $derived(new Map(companies.map((c) => [c._id, c])));
	let errorMsg = $state('');

	async function setStatus(n: NewsItemDTO, status: NewsItemDTO['status']) {
		errorMsg = '';
		try {
			await api(`/news/${n._id}`, 'PATCH', { status });
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}
	const when = (d: string | null) => (d ? formatFuzzy({ precision: 'day', start: d, end: d }, lang) : '');
</script>

<ul class="news">
	{#each items as n (n._id)}
		{@const co = companyById.get(n.companyId)}
		{@const points = forContact ? n.talkingPoints.filter((p) => p.contactId === forContact) : n.talkingPoints}
		<li class={{ fresh: n.status === 'new', pinned: n.status === 'pinned' }}>
			<div class="head">
				<span class="cat" data-cat={n.category}>{enumLabel(t, 'nc_', n.category)}</span>
				{#if showCompany && co}
					<a class="co" href={resolve('/memento/companies/[id]', { id: slugParam(co._id, co.name) })}><CompanyMark company={co} />{co.name}</a>
				{/if}
				<span class="meta">
					{#if n.source}<span>{n.source}</span>{/if}
					{#if n.publishedAt}<span>{when(n.publishedAt)}</span>{/if}
				</span>
			</div>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an external news article -->
			<a class="title" href={n.url} target="_blank" rel="noopener noreferrer">{n.title}<ExternalLink size={13} aria-hidden="true" /></a>
			{#if n.summary}<p class="summary">{n.summary}</p>{/if}
			{#if points.length}
				<ul class="points">
					{#each points as p (p.contactId)}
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
			<div class="tools">
				{#if n.status === 'new'}
					<button type="button" class="m-btn small" onclick={() => setStatus(n, 'seen')}><Check size={13} /> {t.news_seen}</button>
				{/if}
				{#if n.status === 'pinned'}
					<button type="button" class="m-btn small" onclick={() => setStatus(n, 'seen')}><PinOff size={13} /> {t.news_unpin}</button>
				{:else}
					<button type="button" class="m-btn small" onclick={() => setStatus(n, 'pinned')}><Pin size={13} /> {t.news_pin}</button>
				{/if}
				<button type="button" class="m-btn small" onclick={() => setStatus(n, 'dismissed')}><X size={13} /> {t.news_dismiss}</button>
			</div>
		</li>
	{/each}
</ul>
{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}

<style>
	.news {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.news > li {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding: 0.85rem 0 0.85rem 0.9rem;
		border-bottom: 1px solid var(--color-border);
		border-left: 3px solid transparent;
	}
	/* New since you last looked: a rule on the left. */
	.news > li.fresh {
		border-left-color: var(--color-primary);
	}
	.news > li.pinned {
		border-left-color: var(--orange);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		align-items: baseline;
		font-size: 0.78rem;
	}
	.cat {
		padding: 0.05rem 0.5rem;
		border-radius: var(--radius-pill);
		background: var(--color-bg-tertiary);
		color: var(--color-text-secondary);
	}
	.cat[data-cat='leadership'] {
		background: color-mix(in srgb, var(--nord15) 22%, transparent);
	}
	.cat[data-cat='deal'],
	.cat[data-cat='project'] {
		background: color-mix(in srgb, var(--nord14) 22%, transparent);
	}
	.cat[data-cat='restructuring'],
	.cat[data-cat='regulatory'] {
		background: color-mix(in srgb, var(--nord12) 25%, transparent);
	}
	.cat[data-cat='results'] {
		background: color-mix(in srgb, var(--nord8) 25%, transparent);
	}
	.co {
		color: var(--color-text-primary);
		text-decoration: none;
		font-weight: 600;
	}
	.meta {
		display: flex;
		gap: 0.75rem;
		color: var(--color-text-tertiary);
	}
	.title {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 1.05rem;
		line-height: 1.3;
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.title :global(svg) {
		margin-left: 0.3rem;
		color: var(--color-text-tertiary);
	}
	.title:hover {
		color: var(--color-primary);
	}
	.summary {
		margin: 0;
		max-width: 70ch;
		line-height: 1.5;
		color: var(--color-text-secondary);
	}
	.points {
		list-style: none;
		margin: 0.2rem 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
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
	.point {
		font-family: var(--m-serif);
		font-style: italic;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-top: 0.2rem;
		opacity: 0.6;
	}
	.news > li:hover .tools,
	.tools:focus-within {
		opacity: 1;
	}
	.small {
		font-size: 0.75rem;
		padding: 0.15rem 0.6rem;
	}
</style>
