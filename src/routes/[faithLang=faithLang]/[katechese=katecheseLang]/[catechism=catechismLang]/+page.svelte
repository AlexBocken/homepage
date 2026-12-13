<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import { tick } from 'svelte';
	import CatechismFrieze from '#lib/components/faith/ccc/CatechismFrieze.svelte';
	import CatechismContents from '#lib/components/faith/ccc/CatechismContents.svelte';
	import { canonSlug, councilSlug, m, magisteriumSlug, type FaithLang } from '#lib/js/faithI18n.ts';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const lang = $derived(data.lang as FaithLang);
	const t = $derived(m[lang]);

	const sectionHref = (id: string) => resolve('/[faithLang=faithLang]/[katechese=katecheseLang]/[catechism=catechismLang]/[ref=cccRef]', { faithLang: data.faithLang, katechese: data.katechese, catechism: data.catechism, ref: id });
	const registerHref = $derived(resolve('/[faithLang=faithLang]/[katechese=katecheseLang]/[catechism=catechismLang]/register', { faithLang: data.faithLang, katechese: data.katechese, catechism: data.catechism }));
	const glossaryHref = $derived(resolve('/[faithLang=faithLang]/[katechese=katecheseLang]/[catechism=catechismLang]/glossar', { faithLang: data.faithLang, katechese: data.katechese, catechism: data.catechism }));
	// The three bodies the Catechism cites most after Scripture, and which its
	// footnotes now link into.
	const councilHref = $derived(resolve('/[faithLang=faithLang]/[council=councilLang]', { faithLang: data.faithLang, council: councilSlug(lang) }));
	const canonHref = $derived(resolve('/[faithLang=faithLang]/[canon=canonLang]', { faithLang: data.faithLang, canon: canonSlug(lang) }));
	const magisteriumHref = $derived(
		resolve('/[faithLang=faithLang]/[magisterium=magisteriumLang]', { faithLang: data.faithLang, magisterium: magisteriumSlug(lang) })
	);

	/** The strip and the contents are one control: the Part opened in the list,
	 *  and the span of whatever entry is pointed at, shown on the strip. */
	let openPart = $state<string | null>(null);
	let preview = $state<{ from: number; to: number } | null>(null);

	/** A legend on the strip opens its Part in the contents and brings it into view. */
	async function showPart(id: string) {
		openPart = id;
		await tick();
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		document.getElementById(`teil-${id}`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
	}
</script>

<Seo title={`${t.ccc_title} — Bocken`} description={t.ccc_description} lang={lang} />

<article>
	<header>
		<h1>{t.ccc_title}</h1>
		<p class="lead">{t.ccc_description}</p>

		<form class="jump" method="GET" action="">
			<label for="ccc-jump">{t.ccc_search}</label>
			<div class="field">
				<input id="ccc-jump" name="n" type="text" inputmode="numeric" autocomplete="off" value={data.asked} placeholder={t.ccc_search_placeholder} aria-describedby="ccc-jump-hint" />
				<button type="submit">{t.ccc_search_go}</button>
			</div>
			<p class="hint" id="ccc-jump-hint">{t.ccc_search_hint}</p>
		</form>

		<CatechismFrieze
			frieze={data.frieze}
			hrefFor={(id, n) => `${sectionHref(id)}#n${n}`}
			label={t.ccc_frieze_label}
			hint={t.ccc_frieze_hint}
			keys={t.ccc_frieze_keys}
			legends={{ p1: t.ccc_frieze_p1, p2: t.ccc_frieze_p2, p3: t.ccc_frieze_p3, p4: t.ccc_frieze_p4 }}
			{preview}
			onpart={showPart}
		/>

		<nav class="ways">
			<a href={registerHref}>{t.ccc_register}</a>
			<a href={glossaryHref}>{t.ccc_glossary}</a>
			<a href={councilHref}>{t.council_title}</a>
			<a href={canonHref}>{t.canon_title}</a>
			<a href={magisteriumHref}>{t.magisterium_title}</a>
		</nav>
	</header>

	<CatechismContents
		toc={data.toc}
		hrefFor={sectionHref}
		bind:openPart
		{preview}
		onpreview={(span) => (preview = span)}
		introLabel={t.ccc_part_intro}
		label={t.ccc_contents}
	/>

	<footer>
		<p>{t.ccc_copyright}</p>
	</footer>
</article>

<style>
	article {
		max-width: 1000px;
		margin-inline: auto;
		padding-block: 2rem 4rem;
	}
	h1 {
		font-size: var(--text-2xl);
		text-align: center;
		margin-bottom: 0.5rem;
	}
	.lead {
		max-width: 60ch;
		margin: 0 auto 2rem;
		text-align: center;
		color: var(--color-text-secondary);
	}

	/* ---- the jump box ---- */
	.jump {
		max-width: 34rem;
		margin: 0 auto 1.5rem;
	}
	.jump label {
		display: block;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		margin-bottom: 0.4rem;
	}
	.field {
		display: flex;
		gap: 0.5rem;
	}
	input {
		flex: 1;
		min-width: 0;
		padding: 0.6em 1em;
		font: inherit;
		color: var(--color-text-primary);
		background: var(--color-bg-tertiary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
	}
	input:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 1px;
	}
	button {
		padding: 0.6em 1.4em;
		font: inherit;
		cursor: pointer;
		color: var(--color-text-on-primary);
		background: var(--color-primary);
		border: none;
		border-radius: var(--radius-pill);
		transition: background var(--transition-fast);
	}
	button:hover {
		background: var(--color-primary-hover);
	}
	.hint {
		margin: 0.5rem 0 0;
		font-size: var(--text-sm);
		color: var(--color-text-tertiary);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem;
		/* The contents begin straight after, so the row needs room under it. */
		margin: 1.5rem 0 3rem;
	}
	.ways a {
		padding: 0.4em 1.1em;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		color: var(--color-text-secondary);
		text-decoration: none;
		font-size: var(--text-sm);
		transition: color var(--transition-fast), border-color var(--transition-fast);
	}
	.ways a:hover,
	.ways a:focus-visible {
		color: var(--color-primary);
		border-color: var(--color-primary);
	}

	footer {
		margin-top: 3rem;
		text-align: center;
		font-size: var(--text-sm);
		color: var(--color-text-tertiary);
	}

	@media (max-width: 560px) {
		article {
			padding-inline: 1rem;
		}
		h1 {
			font-size: var(--text-xl);
		}
	}
</style>
