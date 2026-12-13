<script lang="ts">
    import { resolve } from '$app/paths';
    import type { PageData } from './$types';
    let { data }: { data: PageData } = $props();
    import TagCloud from '#lib/components/TagCloud.svelte';
    import TagBall from '#lib/components/TagBall.svelte';
    import Seo from '#lib/components/Seo.svelte';

    import { m, type RecipesLang } from '#lib/js/recipesI18n.ts';
    const lang = $derived(data.lang as RecipesLang);
    const t = $derived(m[lang]);
    const labels = $derived({
        title: t.keywords_title,
        siteTitle: t.site_title,
        search: t.search_tags
    });

    let query = $state('');
    const filteredTags = $derived(
        query
            ? data.tags.filter((t: string) => t.toLowerCase().includes(query.toLowerCase()))
            : data.tags
    );
</script>

<Seo
    title={`${labels.title} — ${labels.siteTitle}`}
    description={t.keywords_meta_description}
    lang={lang}
/>
<style>
	.search-wrap {
		max-width: 400px;
		/* The h1 is screen-reader-only, so this is the first thing under the
		   header — it needs the gap the heading would have given it. */
		margin: 2rem auto 1rem;
		padding-inline: 1rem;
	}
	input {
		width: 100%;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill, 999px);
		font-size: 0.9rem;
		background: var(--color-surface);
		color: var(--color-text-primary);
	}
</style>
<h1 class="sr-only">{labels.title}</h1>
<div class="search-wrap">
	<input type="search" placeholder={labels.search} bind:value={query} />
</div>
<section>
<TagCloud>
{#each filteredTags as tag}
	<TagBall {tag} ref={resolve('/[recipeLang=recipeLang]/tag', { recipeLang: data.recipeLang })}>
	</TagBall>
{/each}
</TagCloud>
</section>
