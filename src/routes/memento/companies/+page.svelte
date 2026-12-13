<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import QuickAdd from '#lib/components/memento/QuickAdd.svelte';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/memento/Avatar.svelte';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { page } from '$app/state';
	import QueryInput from '#lib/components/memento/QueryInput.svelte';
	import { attrSlug } from '#lib/memento/search.ts';
	import { parseQuery, rank } from '#lib/memento/query.ts';
	import { COMPANY_SCHEMA, buildCompanySubjects, buildVocab } from '#lib/memento/schemas.ts';
	import { theme } from '#lib/memento/theme.svelte.ts';
	import { photoUrl, type CompanyDTO } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const index = $derived(data.index);

	let q = $state(page.url.searchParams.get('q') ?? '');
	$effect(() => {
		const qs = q ? `?q=${encodeURIComponent(q)}` : '';
		if (qs !== window.location.search) history.replaceState(history.state, '', window.location.pathname + qs);
	});
	const vocab = $derived(buildVocab(index, attrSlug));
	const parsed = $derived(parseQuery(q, COMPANY_SCHEMA));
	let creating = $state(false);
	/** The corner "+": open the form at the top and put the cursor in it. */
	async function openCreate() {
		creating = true;
		await tick();
		const el = document.getElementById('new-company-name');
		el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		el?.focus({ preventScroll: true });
	}
	let name = $state('');
	let industry = $state('');
	let saving = $state(false);
	let errorMsg = $state('');

	// A–Z without a query; best match first with one.
	const shown = $derived.by(() => {
		const hits = rank(buildCompanySubjects(index), parsed).map((r) => r.item.company);
		return parsed.root ? hits : hits.sort((a, b) => a.name.localeCompare(b.name));
	});

	// Logos switch with the theme after mount (the server can't know it).
	let mounted = $state(false);
	$effect(() => {
		mounted = true;
	});
	const logo = (c: CompanyDTO) => (mounted && theme.dark ? c.iconDark || c.icon : c.icon || c.iconDark);

	async function create(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		errorMsg = '';
		try {
			const c = await api<CompanyDTO>('/companies', 'POST', { name, industry });
			await goto(resolve('/memento/companies/[id]', { id: slugParam(c._id, c.name) }));
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head><title>{t.companies} · Memento</title></svelte:head>

{#if !creating}<QuickAdd onclick={openCreate} label={t.new_company} />{/if}

<header class="head">
	<h1>{t.companies}</h1>
</header>

{#if creating}
	<form class="m-card new" onsubmit={create}>
		<div class="m-grid">
			<label class="m-field"><span>{t.company_name}</span><input id="new-company-name" bind:value={name} required autocomplete="off" /></label>
			<label class="m-field"><span>{t.industry}</span><input id="new-company-industry" bind:value={industry} /></label>
		</div>
		{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
		<div class="actions">
			<button type="button" class="m-btn" onclick={() => (creating = false)}>{t.cancel}</button>
			<button type="submit" class="m-btn primary" disabled={saving}>{saving ? t.saving : t.create}</button>
		</div>
	</form>
{/if}

{#if index.companies.length}
	<div class="find">
		<QueryInput bind:value={q} {vocab} warnings={parsed.warnings} schema={COMPANY_SCHEMA} {lang} placeholder={t.q_placeholder_company} />
	</div>
	{#if shown.length}
		<ul class="grid">
			{#each shown as c (c._id)}
				{@const file = logo(c)}
				<li>
					<a class="card" href={resolve('/memento/companies/[id]', { id: slugParam(c._id, c.name) })}>
						<span class="logo">
							{#if file}<img src={photoUrl(file)} alt="" />{:else}<Avatar name={c.name} size={0} shape="square" />{/if}
						</span>
						<span class="name">{c.name}</span>
						{#if c.industry}<span class="line">{c.industry}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="m-muted">{t.no_results}</p>
	{/if}
{:else if !creating}
	<p class="empty">{t.no_companies}</p>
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
		margin-bottom: 1.25rem;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.9rem;
	}
	.find {
		margin-bottom: 1.25rem;
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		gap: 1.25rem 1rem;
	}
	@media (max-width: 560px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.8rem 0.6rem;
		}
	}
	/* Same print language as the face wall: the mark on top, the name below. */
	.card {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding: 0.5rem 0.5rem 0.75rem;
		height: 100%;
		box-sizing: border-box;
		background: var(--color-surface);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		transition:
			scale var(--transition-normal),
			box-shadow var(--transition-normal);
	}
	.card:hover {
		scale: 1.02;
		box-shadow: var(--shadow-hover);
	}
	.logo {
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		margin-bottom: 0.4rem;
		border-radius: 2px;
		background: var(--color-bg-tertiary);
		overflow: hidden;
	}
	/* Height fixed: square icons keep their size, wordmarks spread out sideways
	   instead of shrinking to fit a square. */
	.logo img {
		height: 62%;
		width: auto;
		max-width: 90%;
		object-fit: contain;
	}
	.logo :global(.avatar) {
		width: 100%;
	}
	.name {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 1.05rem;
		line-height: 1.2;
		padding-inline: 0.15rem;
		overflow-wrap: anywhere;
	}
	.line {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		padding-inline: 0.15rem;
	}
	.empty {
		color: var(--color-text-secondary);
		max-width: 34rem;
		line-height: 1.5;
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
