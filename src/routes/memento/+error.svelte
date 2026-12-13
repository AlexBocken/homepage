<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, mementoLang } from '#lib/js/mementoI18n.ts';

	const t = $derived(m[mementoLang(languageStore.value)]);
</script>

<div class="err">
	<h1>{page.status}</h1>
	<p>{page.error?.message ?? t.error_generic}</p>
	<a href={resolve('/memento')}>{t.back}</a>
</div>

<style>
	.err {
		max-width: 600px;
		margin: 4rem auto;
		text-align: center;
		color: var(--color-text-primary);
	}
	.err a {
		color: var(--color-primary);
	}
</style>
