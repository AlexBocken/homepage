<script lang="ts">
    import { resolve } from '$app/paths';
    import type { PageData } from './$types';
    let { data }: { data: PageData } = $props();
    import Seo from '#lib/components/Seo.svelte';

    import { m, type RecipesLang } from '#lib/js/recipesI18n.ts';
    const lang = $derived(data.lang as RecipesLang);
    const t = $derived(m[lang]);
    const isEnglish = $derived(lang === 'en');
    const labels = $derived({
        title: t.icons_title,
        siteTitle: t.site_title
    });
</script>

<Seo
    title={`${labels.title} — ${labels.siteTitle}`}
    description={t.icons_meta_description}
    lang={lang}
/>
<style>
	a{
		font-family: "Noto Color Emoji", "Noto Color Emoji Subset", emoji, sans-serif;
		--padding: 0.5em;
		font-size: 3rem;
		text-decoration: none;
		padding: var(--padding);
		background-color: var(--nord4);
		border-radius: var(--radius-pill);
    		box-shadow: 0em 0em 0.5em 0.2em rgba(0, 0, 0, 0.2);
		text-align: center;
		--width: calc(1.2em + var(--padding) * 2);
		width: var(--width);
		line-height: calc(var(--width) - 2*var(--padding));
		height: var(--width);


	}
	a:hover,
	a:focus-visible
	{
		--angle: 15deg;
		animation: shake 0.5s ease forwards;
	}
	.flex{
		display:flex;
		flex-wrap:wrap;
		gap: 1rem;
		max-width: 500px;
		justify-content: center;
		margin:4rem auto;
	}

@keyframes shake{
    0%{
      transform: rotate(0)
		scale(1,1);
    }
    25%{
    	box-shadow: 0em 0em 0.6em 0.3em rgba(0, 0, 0, 0.2);
      	transform: rotate(var(--angle))
      		scale(1.2,1.2)
      ;
    }
    50%{

    	box-shadow: 0em 0em 0.6em 0.3em rgba(0, 0, 0, 0.2);
      	transform: rotate(calc(-1* var(--angle)))
      		scale(1.2,1.2);
    }
    74%{

    	box-shadow: 0em 0em 0.6em 0.3em rgba(0, 0, 0, 0.2);
  	transform: rotate(var(--angle))
  		scale(1.2, 1.2);
	}
	100%{
      transform: rotate(0)
      	scale(1.2,1.2);
      box-shadow: 0em 0em 0.6em 0.3em rgba(0, 0, 0, 0.2);

    }
  }

</style>
<div class=flex>
{#each data.icons as icon}
	<a href={resolve('/[recipeLang=recipeLang]/icon/[icon]', { recipeLang: data.recipeLang, icon })}>{icon}</a>
{/each}
</div>
