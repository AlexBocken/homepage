<script lang="ts" module>
	import { slugParam } from '#lib/memento/slug.ts';
	export interface OrgCard {
		_id: string;
		name: string;
		photo: string | null;
		role: string;
		stub: boolean;
	}
	export interface ReportingView {
		companyId: string;
		level: string;
		manager: OrgCard | null;
		chain: OrgCard[];
		peers: OrgCard[];
		reports: OrgCard[];
		dotted: OrgCard[];
		dottedFrom: OrgCard[];
	}
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import Avatar from './Avatar.svelte';
	import CompanyMark from './CompanyMark.svelte';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import type { CompanyDTO } from '#lib/memento/types.ts';

	/**
	 * Where someone sits, per current job: their manager above, them among
	 * their peers (same manager), their direct reports below — plus the chain
	 * further up and any dotted lines. A three-row slice of the org chart.
	 */
	let {
		views,
		self,
		companies,
		lang
	}: { views: ReportingView[]; self: { name: string; photo: string | null }; companies: CompanyDTO[]; lang: MementoLang } = $props();

	const t = $derived(m[lang]);
	const companyById = $derived(new Map(companies.map((c) => [c._id, c])));
</script>

{#snippet pill(p: OrgCard)}
	<a class={['pill', { stub: p.stub }]} href={resolve('/memento/c/[id]', { id: slugParam(p._id, p.name) })} title={p.role || undefined}>
		<Avatar file={p.photo} name={p.name} size={26} />
		<span class="who"><span class="name">{p.name}</span>{#if p.role}<span class="role">{p.role}</span>{/if}</span>
	</a>
{/snippet}

{#each views as v (v.companyId)}
	{@const co = companyById.get(v.companyId)}
	<div class="view">
		{#if views.length > 1 || v.level}
			<p class="where">
				{#if co}<a href={resolve('/memento/companies/[id]', { id: slugParam(co._id, co.name) })}><CompanyMark company={co} />{co.name}</a>{/if}
				{#if v.level}<span class="m-muted">{enumLabel(t, 'lvl_', v.level)}</span>{/if}
			</p>
		{/if}

		{#if v.chain.length > 1}
			<p class="chain" aria-label={t.org_above}>
				{#each [...v.chain].reverse() as c, i (c._id)}
					{#if i > 0}<span class="sep" aria-hidden="true">›</span>{/if}
					<a href={resolve('/memento/c/[id]', { id: slugParam(c._id, c.name) })} class={{ stub: c.stub }}>{c.name}</a>
				{/each}
			</p>
		{/if}

		<div class="tiers">
			{#if v.manager}
				<div class="tier">
					<span class="label">{t.reports_to}</span>
					<div class="row">{@render pill(v.manager)}</div>
				</div>
				<span class="stem" aria-hidden="true"></span>
			{/if}
			<div class="tier">
				{#if v.peers.length}<span class="label">{t.org_peers}</span>{/if}
				<div class="row">
					<span class="pill me" aria-current="true"><Avatar file={self.photo} name={self.name} size={26} /><span class="name">{self.name}</span></span>
					{#each v.peers as p (p._id)}{@render pill(p)}{/each}
				</div>
			</div>
			{#if v.reports.length}
				<span class="stem" aria-hidden="true"></span>
				<div class="tier">
					<span class="label">{t.org_reports}</span>
					<div class="row">{#each v.reports as p (p._id)}{@render pill(p)}{/each}</div>
				</div>
			{/if}
		</div>

		{#if v.dotted.length || v.dottedFrom.length}
			<dl class="dotted">
				{#if v.dotted.length}
					<div><dt>┄ {t.dotted_to}</dt><dd>{#each v.dotted as p (p._id)}{@render pill(p)}{/each}</dd></div>
				{/if}
				{#if v.dottedFrom.length}
					<div><dt>┄ {t.org_dotted_from}</dt><dd>{#each v.dottedFrom as p (p._id)}{@render pill(p)}{/each}</dd></div>
				{/if}
			</dl>
		{/if}
	</div>
{/each}

<style>
	.view + .view {
		margin-top: 1.5rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--color-border);
	}
	.where {
		display: flex;
		gap: 0.75rem;
		align-items: baseline;
		margin: 0 0 0.6rem;
	}
	.where a {
		color: inherit;
		text-decoration: none;
		font-weight: 600;
	}
	.chain {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		align-items: baseline;
		margin: 0 0 0.75rem;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.chain a {
		color: inherit;
		text-decoration: none;
	}
	.chain a:hover {
		color: var(--color-primary);
	}
	.chain a.stub {
		font-style: italic;
	}
	.sep {
		color: var(--color-text-tertiary);
	}
	.tiers {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}
	.tier {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.label {
		font-size: 0.75rem;
		color: var(--color-text-tertiary);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	/* A short vertical line between tiers: the reporting line itself. */
	.stem {
		display: block;
		width: 1px;
		height: 0.9rem;
		margin: 0.25rem 0 0.15rem 1.15rem;
		background: var(--color-border);
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.2rem 0.7rem 0.2rem 0.25rem;
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		font-size: 0.85rem;
		max-width: 100%;
		transition: scale var(--transition-fast);
	}
	a.pill:hover {
		scale: 1.03;
	}
	.pill.stub {
		background: transparent;
		box-shadow: none;
		border: 1px dashed var(--color-text-tertiary);
	}
	.pill.me {
		background: var(--color-primary);
		color: var(--color-text-on-primary);
		font-weight: 600;
	}
	.who {
		display: flex;
		flex-direction: column;
		line-height: 1.15;
		min-width: 0;
	}
	.name {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.role {
		font-size: 0.7rem;
		color: var(--color-text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 14rem;
	}
	.dotted {
		margin: 0.9rem 0 0;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.dotted > div {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 0.75rem;
		align-items: center;
	}
	.dotted dt {
		font-size: 0.78rem;
		color: var(--color-text-tertiary);
	}
	.dotted dd {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	@media (prefers-reduced-motion: reduce) {
		.pill {
			transition: none;
		}
		a.pill:hover {
			scale: none;
		}
	}
</style>
