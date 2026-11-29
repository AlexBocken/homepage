<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ContactForm from '$lib/components/memento/ContactForm.svelte';
	import { languageStore } from '$lib/stores/language.svelte';
	import { m, mementoLang } from '$lib/js/mementoI18n';
	import { api } from '$lib/memento/api';
	import { emptyContactInput, type ContactDTO, type ContactInput } from '$lib/memento/types';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	async function create(input: ContactInput) {
		const c = await api<ContactDTO>('/contacts', 'POST', input);
		await goto(resolve('/memento/c/[id]', { id: c._id }));
	}
</script>

<svelte:head><title>{t.add_contact} · Memento</title></svelte:head>

<h1>{t.add_contact}</h1>
<ContactForm
	initial={emptyContactInput()}
	companies={data.companies}
	projects={data.projects}
	tagSuggestions={data.tags}
	tagCounts={data.tagCounts}
	attributes={data.attributes}
	contactNames={data.contactNames}
	{lang}
	compact
	submitLabel={t.create}
	onsubmit={create}
/>

<style>
	h1 {
		font-size: 1.6rem;
		margin: 0 0 1rem;
	}
</style>
