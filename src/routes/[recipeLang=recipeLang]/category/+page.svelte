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
        title: t.categories_title,
        siteTitle: t.site_title
    });
</script>

<Seo
    title={`${labels.title} — ${labels.siteTitle}`}
    description={t.categories_meta_description}
    lang={lang}
/>
<style>
	/* The h1 is screen-reader-only, so the cloud is the first thing under the
	   header — it needs the gap the heading would have given it. */
	section {
		margin-top: 2rem;
	}
</style>
<h1 class="sr-only">{labels.title}</h1>
<section>
<TagCloud>
{#each data.categories as tag}
	<TagBall {tag} ref={resolve('/[recipeLang=recipeLang]/category', { recipeLang: data.recipeLang })}>
	</TagBall>
{/each}
</TagCloud>
</section>
