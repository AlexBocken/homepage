<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Trash from '@lucide/svelte/icons/trash-2';
	import Toggle from '$lib/components/Toggle.svelte';
	import { page } from '$app/state';
	import Download from '@lucide/svelte/icons/download';
	import Upload from '@lucide/svelte/icons/upload';
	import { parseVCards, type ParsedCard } from '$lib/memento/vcard';
	import { emptyContactInput } from '$lib/memento/types';
	import { linkedinFromText } from '$lib/memento/quickadd';
	import { clearOffline, lastOfflineSync, offlineEnabled, setOfflineEnabled, syncOffline } from '$lib/memento/offline';
	import { onMount } from 'svelte';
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

	// The bookmarklet: on a LinkedIn profile, read name + headline from the
	// page and open a filled-in Memento form. Nothing else leaves the page.
	const bookmarklet = $derived(
		'javascript:(()=>{' +
			"const h=document.querySelector('main h1')||document.querySelector('h1');" +
			"const n=((h&&h.textContent)||document.title.replace(/^\\(\\d+\\)\\s*/,'').replace(/\\s*\\|.*$/,'')).trim();" +
			"const r=document.querySelector('.text-body-medium.break-words');" +
			"const u=location.origin+location.pathname;" +
			`window.open('${page.url.origin}/memento/new?linkedin='+encodeURIComponent(u)+'&name='+encodeURIComponent(n)+'&role='+encodeURIComponent(r?r.textContent.trim():''),'_blank');` +
			'})()'
	);

	// vCard import: parse in the browser, preview, then create one by one
	// through the normal API (so every check still applies).
	let cards = $state<(ParsedCard & { pick: boolean; dupe: boolean })[]>([]);
	let importing = $state(false);
	let imported = $state(0);
	let importError = $state('');
	async function readVcf(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		importError = '';
		imported = 0;
		if (!file) return;
		const parsed = parseVCards(await file.text(), emptyContactInput);
		if (!parsed.length) {
			importError = t.vcard_none;
			cards = [];
			return;
		}
		const names = new Set(data.existing.names);
		const emails = new Set(data.existing.emails);
		const li = new Set(data.existing.linkedin);
		cards = parsed.map((c) => {
			const dupe =
				names.has(c.name.toLowerCase()) ||
				c.emails.some((x) => emails.has(x.toLowerCase())) ||
				(!!c.input.linkedinUrl && li.has(linkedinFromText(c.input.linkedinUrl)));
			return { ...c, pick: !dupe, dupe };
		});
	}
	async function importPicked() {
		importing = true;
		importError = '';
		imported = 0;
		for (const c of cards.filter((x) => x.pick)) {
			try {
				await api('/contacts', 'POST', { ...c.input, linkedinUrl: linkedinFromText(c.input.linkedinUrl) });
				imported++;
			} catch (err) {
				importError = `${c.name}: ${err instanceof Error ? err.message : t.error_generic}`;
			}
		}
		importing = false;
		cards = [];
		await invalidateAll();
	}

	// Offline on this device (opt-in: private data on the device).
	let offlineOn = $state(false);
	let offlineAt = $state<number | null>(null);
	let offlineMsg = $state('');
	let offlineBusy = $state(false);
	onMount(() => {
		offlineOn = offlineEnabled();
		offlineAt = lastOfflineSync();
	});
	async function offlineSync() {
		offlineBusy = true;
		offlineMsg = '';
		const r = await syncOffline().catch(() => null);
		offlineBusy = false;
		offlineAt = lastOfflineSync();
		offlineMsg = r ? t.offline_synced.replace('{n}', String(r.people)) : t.offline_unavailable;
	}
	async function offlineToggle(on: boolean) {
		offlineMsg = '';
		if (on) {
			await setOfflineEnabled(true);
			await offlineSync();
		} else {
			const n = await clearOffline();
			offlineAt = null;
			offlineMsg = t.offline_removed.replace('{n}', String(n));
		}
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
	<h2>{t.quickadd}</h2>
	<p class="m-hint">{t.bookmarklet_hint}</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a bookmarklet, dragged to the bookmarks bar -->
	<a class="m-btn primary bookmarklet" href={bookmarklet} onclick={(e) => e.preventDefault()}>{t.bookmarklet_label}</a>
	<p class="m-hint share">{t.share_hint}</p>
</section>

<section class="m-card m-section">
	<h2>{t.offline_title}</h2>
	<p class="m-hint">{t.offline_hint}</p>
	<div class="nudge-toggle"><Toggle bind:checked={offlineOn} label={t.offline_toggle} onchange={() => offlineToggle(offlineOn)} /></div>
	{#if offlineOn}
		<div class="vcard-actions">
			<button type="button" class="m-btn" disabled={offlineBusy} onclick={offlineSync}>{offlineBusy ? t.saving : t.offline_sync_now}</button>
			{#if offlineAt}<span class="m-muted when">{t.offline_last} {new Date(offlineAt).toLocaleString(lang === 'de' ? 'de-CH' : 'en-GB')}</span>{/if}
		</div>
	{/if}
	{#if offlineMsg}<p class="m-muted" role="status">{offlineMsg}</p>{/if}
</section>

<section class="m-card m-section">
	<h2>{t.vcard_title}</h2>
	<p class="m-hint">{t.vcard_hint}</p>
	<div class="vcard-actions">
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a file download, not a page -->
		<a class="m-btn" href="/api/memento/export.vcf" download><Download size={15} /> {t.vcard_export}</a>
		<label class="m-btn">
			<Upload size={15} />
			{t.vcard_import}
			<input id="vcard-file" class="file" type="file" accept=".vcf,text/vcard,text/x-vcard" onchange={readVcf} />
		</label>
	</div>
	{#if cards.length}
		<ul class="cards">
			{#each cards as c, i (i)}
				<li>
					<label>
						<input type="checkbox" bind:checked={c.pick} />
						<span class="who">
							<strong>{c.name}</strong>
							<span class="m-muted">{[c.input.employment[0]?.role, c.input.employment[0]?.companyName].filter(Boolean).join(', ')}</span>
						</span>
						{#if c.dupe}<span class="dupe">{t.vcard_dupe}</span>{/if}
					</label>
				</li>
			{/each}
		</ul>
		<div class="vcard-actions">
			<button type="button" class="m-btn" onclick={() => (cards = [])}>{t.cancel}</button>
			<button type="button" class="m-btn primary" disabled={importing || !cards.some((c) => c.pick)} onclick={importPicked}>
				{importing ? t.saving : t.vcard_import_n.replace('{n}', String(cards.filter((c) => c.pick).length))}
			</button>
		</div>
	{/if}
	{#if imported}<p class="m-muted" role="status">{t.vcard_done.replace('{n}', String(imported))}</p>{/if}
	{#if importError}<p class="m-error" role="alert">{importError}</p>{/if}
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
	.when {
		align-self: center;
		font-size: 0.85rem;
	}
	.vcard-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
	.vcard-actions label {
		cursor: pointer;
	}
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.m-btn:has(.file:focus-visible) {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.cards {
		list-style: none;
		margin: 0.9rem 0 0;
		padding: 0;
		max-height: 24rem;
		overflow-y: auto;
		border-top: 1px solid var(--color-border);
	}
	.cards li {
		border-bottom: 1px solid var(--color-border);
	}
	.cards label {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.45rem 0.25rem;
		cursor: pointer;
	}
	.cards .who {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		font-size: 0.9rem;
	}
	.dupe {
		font-size: 0.75rem;
		color: var(--orange);
		white-space: nowrap;
	}
	.bookmarklet {
		margin: 0.75rem 0;
		cursor: grab;
	}
	.share {
		margin-top: 0.25rem;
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
