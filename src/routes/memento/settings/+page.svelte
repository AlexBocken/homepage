<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Trash from '@lucide/svelte/icons/trash-2';
	import Toggle from '$lib/components/Toggle.svelte';
	import { confirm } from '$lib/js/confirmDialog.svelte';
	import { languageStore } from '$lib/stores/language.svelte';
	import { m, enumLabel, mementoLang } from '$lib/js/mementoI18n';
	import { api } from '$lib/memento/api';
	import { ATTRIBUTE_KINDS, type AttributeDefDTO, type AttributeKind } from '$lib/memento/types';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	// Reminders: shown in months, stored in days.
	// svelte-ignore state_referenced_locally
	let nudgesEnabled = $state(data.settings.nudgesEnabled);
	let months = $state<Record<number, number>>(Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, Math.round(data.settings.intervals[k] / 30)])));
	let savedNudges = $state(false);
	async function saveNudges() {
		savedNudges = false;
		await run(() =>
			api('/settings', 'PUT', {
				nudgesEnabled,
				intervals: Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, Math.max(1, Math.round((months[k] || 1) * 30))]))
			})
		);
		if (!errorMsg) savedNudges = true;
	}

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
	<h2>{t.nudges}</h2>
	<p class="m-hint">{t.nudges_hint}</p>
	<div class="nudge-toggle"><Toggle bind:checked={nudgesEnabled} label={t.nudges_enabled} /></div>
	{#if nudgesEnabled}
		<div class="intervals">
			{#each [5, 4, 3, 2, 1] as k (k)}
				<label class="m-field">
					<span>{t.closeness_n.replace('{n}', String(k))} <span class="pips" aria-hidden="true">{'●'.repeat(k)}{'○'.repeat(5 - k)}</span></span>
					<span class="months"><input id="interval-{k}" type="number" min="1" max="120" bind:value={months[k]} /> {t.months}</span>
				</label>
			{/each}
		</div>
	{/if}
	<div class="nudge-actions">
		{#if savedNudges}<span class="m-muted" role="status">✓</span>{/if}
		<button type="button" class="m-btn primary" onclick={saveNudges}>{t.save}</button>
	</div>
</section>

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
	.nudge-toggle {
		margin: 0.75rem 0;
	}
	.intervals {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 0.75rem;
	}
	.pips {
		color: var(--color-text-tertiary);
		letter-spacing: 0.05em;
		margin-left: 0.25rem;
	}
	.months {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.months input {
		width: 5rem;
	}
	.nudge-actions {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 0.75rem;
		margin-top: 1rem;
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
