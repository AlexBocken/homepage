<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { resolve } from '$app/paths';
	import Avatar from './Avatar.svelte';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { contactName, primaryPhoto } from '#lib/memento/types.ts';
	import type { CompanyOrg, OrgNode } from '#lib/memento/org.ts';

	/**
	 * An org chart as nested lists: the hierarchy is real markup (screen readers
	 * get "list, 3 items, level 2"), the connectors are pure CSS. Cards link to
	 * the person, or — in edit mode — select them. Big branches collapse.
	 */
	let {
		org,
		lang,
		editing = false,
		selected = null,
		onselect,
		nameOf
	}: {
		org: CompanyOrg;
		lang: MementoLang;
		editing?: boolean;
		selected?: string | null;
		onselect?: (id: string) => void;
		/** Names of managers outside this company. */
		nameOf: (id: string) => string;
	} = $props();

	const t = $derived(m[lang]);
	let collapsed = $state<Record<string, boolean>>({});
	// Branches bigger than this start folded, so a large org opens readable.
	const FOLD_AT = 12;
	const isFolded = (n: OrgNode) => collapsed[n.contact._id] ?? (n.size > FOLD_AT && !n.children.some((c) => c.contact._id === selected));
</script>

{#snippet card(n: OrgNode)}
	{@const name = contactName(n.contact)}
	{@const inner = { photo: primaryPhoto(n.contact)?.file ?? null }}
	{#if editing}
		<button
			type="button"
			class={['card', { stub: n.contact.stub, selected: selected === n.contact._id }]}
			aria-pressed={selected === n.contact._id}
			onclick={() => onselect?.(n.contact._id)}
		>
			{@render body(n, name, inner.photo)}
		</button>
	{:else}
		<a class={['card', { stub: n.contact.stub }]} href={resolve('/memento/c/[id]', { id: slugParam(n.contact._id, name) })}>
			{@render body(n, name, inner.photo)}
		</a>
	{/if}
{/snippet}

{#snippet body(n: OrgNode, name: string, photo: string | null)}
	<Avatar file={photo} {name} size={40} />
	<span class="text">
		<span class="name">{name}</span>
		{#if n.job.role}<span class="role">{n.job.role}</span>{/if}
		<span class="meta">
			{#if n.job.level}<span class="lvl">{enumLabel(t, 'lvl_', n.job.level)}</span>{/if}
			{#if n.contact.stub}<span class="stub-tag">{t.stub}</span>{/if}
		</span>
		{#if n.dotted.length}<span class="dotted" title={t.dotted_to}>┄ {n.dotted.map((d) => contactName(d)).join(', ')}</span>{/if}
		{#if n.job.reportsTo && !n.managerElsewhere && !org.nodes.has(n.job.reportsTo)}
			<span class="elsewhere">↑ {t.org_manager_elsewhere} {nameOf(n.job.reportsTo)}</span>
		{:else if n.managerElsewhere}
			<span class="elsewhere">↑ {t.org_manager_elsewhere} {contactName(n.managerElsewhere)}</span>
		{/if}
	</span>
{/snippet}

{#snippet branch(n: OrgNode)}
	<li>
		{@render card(n)}
		{#if n.children.length}
			{@const folded = isFolded(n)}
			<button
				type="button"
				class="fold"
				aria-expanded={!folded}
				onclick={() => (collapsed[n.contact._id] = !folded)}
				title={folded ? t.org_expand : t.org_collapse}
			>
				{folded ? `+${n.size}` : '−'}
			</button>
			{#if !folded}
				<ul>
					{#each n.children as ch (ch.contact._id)}{@render branch(ch)}{/each}
				</ul>
			{/if}
		{/if}
	</li>
{/snippet}

<div class="org">
	{#each org.roots as root (root.contact._id)}
		<div class="tree" role="group" aria-label={contactName(root.contact)}>
			<ul>{@render branch(root)}</ul>
		</div>
	{/each}
	{#if org.unplaced.length}
		<div class="unplaced">
			<h3>{t.org_unplaced}</h3>
			<ul>
				{#each org.unplaced as n (n.contact._id)}<li>{@render card(n)}</li>{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.org {
		--line: var(--color-border);
		--gap: 1.4rem;
		display: flex;
		flex-direction: column;
		gap: 1.75rem;
	}
	/* Each tree scrolls sideways on its own when it's wider than the page. */
	.tree {
		overflow-x: auto;
		padding: 0.25rem 0.25rem 0.75rem;
	}
	.tree ul {
		display: flex;
		justify-content: center;
		margin: 0;
		padding: var(--gap) 0 0;
		position: relative;
		width: max-content;
		min-width: 100%;
	}
	.tree > ul {
		padding-top: 0;
	}
	.tree li {
		list-style: none;
		position: relative;
		padding: var(--gap) 0.35rem 0;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.tree > ul > li {
		padding-top: 0;
	}
	/* Connectors: a horizontal rule over siblings, a stem down to each card. */
	.tree li::before,
	.tree li::after {
		content: '';
		position: absolute;
		top: 0;
		right: 50%;
		width: 50%;
		height: var(--gap);
		border-top: 1px solid var(--line);
	}
	.tree li::after {
		right: auto;
		left: 50%;
		border-left: 1px solid var(--line);
	}
	/* An only child hangs straight off the parent's stem; roots have no rule. */
	.tree li:only-child::before,
	.tree li:only-child::after,
	.tree > ul > li::before,
	.tree > ul > li::after {
		display: none;
	}
	.tree li:only-child {
		padding-top: 0;
	}
	.tree li:first-child::before,
	.tree li:last-child::after {
		border: 0 none;
	}
	.tree li:last-child::before {
		border-right: 1px solid var(--line);
		border-radius: 0 6px 0 0;
	}
	.tree li:first-child::after {
		border-radius: 6px 0 0 0;
	}
	.tree ul ul::before {
		content: '';
		position: absolute;
		top: 0;
		left: 50%;
		height: var(--gap);
		border-left: 1px solid var(--line);
	}

	.card {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		width: 12.5rem;
		box-sizing: border-box;
		padding: 0.5rem 0.6rem;
		background: var(--color-surface);
		border: 1px solid transparent;
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		text-align: left;
		font: inherit;
		cursor: pointer;
		transition:
			scale var(--transition-fast),
			box-shadow var(--transition-fast);
	}
	.card:hover {
		scale: 1.02;
		box-shadow: var(--shadow-hover);
	}
	.card.stub {
		background: transparent;
		border: 1px dashed var(--color-text-tertiary);
		box-shadow: none;
	}
	.card.selected {
		border-color: var(--color-primary);
		box-shadow: 0 0 0 2px var(--color-primary);
	}
	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}
	.name {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 0.95rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.role {
		font-size: 0.75rem;
		color: var(--color-text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		display: flex;
		gap: 0.35rem;
		font-size: 0.68rem;
	}
	.meta:empty {
		display: none;
	}
	.lvl {
		color: var(--color-text-tertiary);
	}
	.stub-tag {
		color: var(--color-text-tertiary);
		font-style: italic;
	}
	.dotted,
	.elsewhere {
		font-size: 0.68rem;
		color: var(--color-text-tertiary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fold {
		position: relative;
		z-index: 1;
		margin-top: -0.55rem;
		min-width: 1.5rem;
		height: 1.1rem;
		padding: 0 0.35rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-pill);
		background: var(--color-bg-primary);
		color: var(--color-text-secondary);
		font-size: 0.7rem;
		line-height: 1;
		cursor: pointer;
	}
	.fold:hover {
		color: var(--color-text-primary);
		border-color: var(--color-text-secondary);
	}
	.unplaced h3 {
		font-size: 0.95rem;
		margin: 0 0 0.6rem;
		color: var(--color-text-secondary);
	}
	.unplaced ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	@media (prefers-reduced-motion: reduce) {
		.card {
			transition: none;
		}
		.card:hover {
			scale: none;
		}
	}
</style>
