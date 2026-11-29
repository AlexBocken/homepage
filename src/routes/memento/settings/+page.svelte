<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Trash from '@lucide/svelte/icons/trash-2';
	import { confirm } from '$lib/js/confirmDialog.svelte';
	import { languageStore } from '$lib/stores/language.svelte';
	import { m, enumLabel, mementoLang } from '$lib/js/mementoI18n';
	import { api } from '$lib/memento/api';
	import { ATTRIBUTE_KINDS, type AttributeDefDTO, type AttributeKind } from '$lib/memento/types';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	let label = $state('');
	let kind = $state<AttributeKind>('text');
	let options = $state('');
	let errorMsg = $state('');

	const split = (s: string) =>
		s
			.split(',')
			.map((x) => x.trim())
			.filter(Boolean);

	async function run(fn: () => Promise<unknown>) {
		errorMsg = '';
		try {
			await fn();
			await invalidateAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		}
	}

	async function add(e: SubmitEvent) {
		e.preventDefault();
		await run(() => api('/attributes', 'POST', { label, kind, options: split(options) }));
		if (!errorMsg) {
			label = '';
			options = '';
			kind = 'text';
		}
	}

	async function remove(a: AttributeDefDTO) {
		if (!(await confirm(t.confirm_delete_attribute, { destructive: true, confirmText: t.delete, cancelText: t.cancel }))) return;
		await run(() => api(`/attributes/${a._id}`, 'DELETE'));
	}

	async function saveOptions(a: AttributeDefDTO, value: string) {
		await run(() => api(`/attributes/${a._id}`, 'PUT', { label: a.label, kind: a.kind, options: split(value) }));
	}
</script>

<svelte:head><title>{t.nav_settings} · Memento</title></svelte:head>

<h1>{t.nav_settings}</h1>

<section class="m-card m-section">
	<h2>{t.custom_attributes}</h2>
	<p class="m-hint">{t.custom_attributes_hint}</p>

	{#if data.attributes.length}
		<ul class="attrs">
			{#each data.attributes as a (a._id)}
				<li>
					<div class="attr-head">
						<strong>{a.label}</strong>
						<span class="m-tag">{enumLabel(t, 'ak_', a.kind)}</span>
						<button type="button" class="m-btn icon danger" aria-label="{t.delete} {a.label}" onclick={() => remove(a)}><Trash size={14} /></button>
					</div>
					{#if a.kind !== 'text'}
						<label class="m-field">
							<span>{t.attribute_options} ({t.comma_hint})</span>
							<input value={a.options.join(', ')} onchange={(e) => saveOptions(a, (e.currentTarget as HTMLInputElement).value)} />
						</label>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="m-muted">{t.no_attributes}</p>
	{/if}

	<form class="add" onsubmit={add}>
		<div class="m-grid">
			<label class="m-field"><span>{t.label}</span><input id="attr-label" bind:value={label} required /></label>
			<label class="m-field">
				<span>{t.attribute_kind}</span>
				<select id="attr-kind" bind:value={kind}>
					{#each ATTRIBUTE_KINDS as k (k)}<option value={k}>{enumLabel(t, 'ak_', k)}</option>{/each}
				</select>
			</label>
			{#if kind !== 'text'}
				<label class="m-field"><span>{t.attribute_options}</span><input id="attr-options" bind:value={options} placeholder={t.comma_hint} /></label>
			{/if}
		</div>
		<button type="submit" class="m-btn primary">+ {t.add_attribute}</button>
	</form>
	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
</section>

<style>
	h1 {
		font-size: 1.6rem;
		margin: 0 0 1rem;
	}
	.attrs {
		list-style: none;
		padding: 0;
		margin: 0.75rem 0;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.attrs li {
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.attr-head {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}
	.attr-head button {
		margin-left: auto;
	}
	.add {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		align-items: flex-start;
		margin-top: 1rem;
	}
	.add .m-grid {
		width: 100%;
	}
</style>
