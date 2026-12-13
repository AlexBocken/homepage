<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ContactForm from '#lib/components/memento/ContactForm.svelte';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { contactName, type ContactInput } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const initial = $derived.by((): ContactInput => {
		const { _id, photos, lastContactAt, createdAt, updatedAt, ...rest } = data.contact;
		void _id;
		void photos;
		void lastContactAt;
		void createdAt;
		void updatedAt;
		return rest;
	});

	async function save(input: ContactInput) {
		await api(`/contacts/${data.contact._id}`, 'PUT', input);
		await goto(resolve('/memento/c/[id]', { id: slugParam(data.contact._id, contactName(input)) }), { refreshAll: true });
	}
</script>

<svelte:head><title>{t.edit} · {contactName(data.contact)} · Memento</title></svelte:head>

<h1>{contactName(data.contact)}</h1>
{#key data.contact._id}
	<ContactForm
		{initial}
		companies={data.companies}
		projects={data.projects}
		tagSuggestions={data.tags}
		tagCounts={data.tagCounts}
		attributes={data.attributes}
		contactNames={data.contactNames}
		selfId={data.contact._id}
		{lang}
		submitLabel={t.save}
		onsubmit={save}
		oncancel={() => goto(resolve('/memento/c/[id]', { id: slugParam(data.contact._id, contactName(data.contact)) }))}
	/>
{/key}

<style>
	h1 {
		font-size: 1.6rem;
		margin: 0 0 1rem;
	}
</style>
