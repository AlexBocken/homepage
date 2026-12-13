<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ContactForm from '#lib/components/memento/ContactForm.svelte';
	import QrScanner from '#lib/components/memento/QrScanner.svelte';
	import ScanLine from '@lucide/svelte/icons/scan-line';
	import Toggle from '#lib/components/Toggle.svelte';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, mementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { linkedinFromText } from '#lib/memento/quickadd.ts';
	import { contactName, emptyContactInput, type ContactDTO, type ContactInput } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	// Pre-filled from a link, a share or the bookmarklet (see quickadd.ts).
	const initial = $derived.by((): ContactInput => {
		const base = emptyContactInput();
		const q = data.quick;
		if (!q) return base;
		return {
			...base,
			name: { given: q.given, family: q.family, display: '' },
			linkedinUrl: q.linkedinUrl,
			// Every job the profile shows (bookmarklet), else the one from the headline.
			employment: q.jobs.length
				? q.jobs.map((j) => ({ companyName: j.companyName, role: j.role, from: j.from, to: j.to, ended: j.ended, reportsTo: null, dottedTo: [], level: '' as const }))
				: q.companyName || q.role
					? [{ companyName: q.companyName, role: q.role, from: null, to: null, ended: q.ended, reportsTo: null, dottedTo: [], level: '' as const }]
					: []
		};
	});

	let pasted = $state('');
	let scanning = $state(false);
	let quickError = $state('');

	function useLink(text: string) {
		quickError = '';
		const url = linkedinFromText(text);
		if (!url) {
			quickError = t.quick_not_linkedin;
			return;
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string
		goto(resolve('/memento/new') + `?linkedin=${encodeURIComponent(url)}`);
	}

	// The LinkedIn profile photo the bookmarklet found: kept unless switched off.
	let usePhoto = $state(true);

	async function create(input: ContactInput) {
		const c = await api<ContactDTO>('/contacts', 'POST', input);
		let photoFailed = false;
		if (data.quick?.photoUrl && usePhoto) {
			try {
				await api(`/contacts/${c._id}/photos`, 'POST', { url: data.quick.photoUrl });
			} catch {
				photoFailed = true; // the contact is saved; the page says the photo wasn't
			}
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query string
		await goto(resolve('/memento/c/[id]', { id: slugParam(c._id, contactName(c)) }) + (photoFailed ? '?nophoto=1' : ''));
	}
</script>

<svelte:head><title>{t.add_contact} · Memento</title></svelte:head>

<h1>{t.add_contact}</h1>

<form
	class="quick"
	onsubmit={(e) => {
		e.preventDefault();
		useLink(pasted);
	}}
>
	<label class="m-field link">
		<span>{t.quick_label}</span>
		<input
			id="quick-link"
			type="url"
			inputmode="url"
			bind:value={pasted}
			placeholder="https://www.linkedin.com/in/…"
			onpaste={(e) => {
				const text = e.clipboardData?.getData('text') ?? '';
				if (linkedinFromText(text)) {
					e.preventDefault();
					useLink(text);
				}
			}}
		/>
	</label>
	<button type="submit" class="m-btn">{t.quick_fill}</button>
	<button type="button" class="m-btn" onclick={() => ((quickError = ''), (scanning = true))}><ScanLine size={16} /> {t.quick_scan}</button>
</form>
{#if quickError}<p class="m-error" role="alert">{quickError}</p>{/if}
{#if data.quick}<p class="filled">{t.quick_filled}</p>{/if}
{#if data.quick?.photoUrl}
	<div class="li-photo">
		<img src={data.quick.photoUrl} alt="" referrerpolicy="no-referrer" class={{ off: !usePhoto }} />
		<Toggle bind:checked={usePhoto} label={t.quick_photo} />
	</div>
{/if}

{#if scanning}
	<QrScanner
		labels={{ close: t.cancel, hint: t.quick_scan_hint, noCamera: t.quick_no_camera, failed: t.quick_scan_failed }}
		onclose={() => (scanning = false)}
		onresult={(text) => {
			scanning = false;
			useLink(text);
		}}
	/>
{/if}

{#key initial}
	<ContactForm
		{initial}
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
{/key}

<style>
	.li-photo {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin: 0 0 1rem;
	}
	.li-photo img {
		width: 72px;
		height: 72px;
		border-radius: 50%;
		object-fit: cover;
		background: var(--color-bg-tertiary);
		transition: opacity var(--transition-normal, 200ms);
	}
	.li-photo img.off {
		opacity: 0.35;
	}
	h1 {
		font-size: 1.6rem;
		margin: 0 0 1rem;
	}
	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: flex-end;
		padding: 0.9rem 1rem;
		margin-bottom: 0.75rem;
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-sm);
	}
	.link {
		flex: 1 1 16rem;
	}
	.filled {
		margin: 0 0 1rem;
		padding-left: 0.75rem;
		border-left: 3px solid var(--color-primary);
		color: var(--color-text-secondary);
		font-size: 0.9rem;
	}
</style>
