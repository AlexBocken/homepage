<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import OrgChart from './OrgChart.svelte';
	import EntityPicker, { type PickItem } from './EntityPicker.svelte';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';
	import { companyOrg, currentJobsAt } from '#lib/memento/org.ts';
	import { LEVELS, contactName, type CompanyDTO, type ContactDTO, type Level } from '#lib/memento/types.ts';

	/**
	 * A company's org chart, and editing it in place: pick a card, set whom
	 * they report to (or name a placeholder), dotted lines and level; add
	 * placeholders for people you know of but haven't met.
	 */
	let {
		company,
		people,
		contactNames,
		lang
	}: {
		company: CompanyDTO;
		/** Everyone with a job at the company (current or past). */
		people: ContactDTO[];
		/** All my contacts, for picking managers elsewhere. */
		contactNames: { _id: string; name: string; photo?: string | null; archived?: boolean }[];
		lang: MementoLang;
	} = $props();

	const t = $derived(m[lang]);
	const org = $derived(companyOrg(people, company._id));
	const hasLines = $derived(org.roots.length > 0);
	const nameOf = (id: string) => contactNames.find((c) => c._id === id)?.name ?? '?';

	let editing = $state(false);
	let selected = $state<string | null>(null);
	let errorMsg = $state('');
	let saving = $state(false);

	// The line being edited (a copy of the selected person's current job here).
	let reports = $state<string[]>([]);
	let reportsName = $state('');
	let dotted = $state<string[]>([]);
	let level = $state<Level | ''>('');

	const sel = $derived(selected ? (people.find((p) => p._id === selected) ?? null) : null);
	// Colleagues at this company first, then everyone else.
	const items = $derived.by((): PickItem[] => {
		const here = new Set(org.nodes.keys());
		const all = contactNames.filter((c) => !c.archived && c._id !== selected);
		const toItem = (c: (typeof all)[number]): PickItem => ({
			id: c._id,
			label: c.name,
			photo: c.photo ?? null,
			sub: org.nodes.get(c._id)?.job.role || undefined
		});
		return [...all.filter((c) => here.has(c._id)).map(toItem), ...all.filter((c) => !here.has(c._id)).map(toItem)];
	});

	function select(id: string) {
		selected = id;
		errorMsg = '';
		const job = currentJobsAt(people.find((p) => p._id === id)!, company._id)[0];
		reports = job?.reportsTo ? [job.reportsTo] : [];
		reportsName = '';
		dotted = [...(job?.dottedTo ?? [])];
		level = job?.level ?? '';
	}

	async function saveLine() {
		if (!selected) return;
		saving = true;
		errorMsg = '';
		try {
			await api(`/companies/${company._id}/org`, 'PATCH', {
				contactId: selected,
				reportsTo: reports[0] ?? null,
				reportsToName: reports.length ? '' : reportsName.trim(),
				dottedTo: dotted,
				level
			});
			await refreshAll();
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}

	// A placeholder: name, role, and whom they report to.
	let phName = $state('');
	let phRole = $state('');
	let phReports = $state<string[]>([]);
	async function addPlaceholder(e: SubmitEvent) {
		e.preventDefault();
		const parts = phName.trim().split(/\s+/);
		if (!parts[0]) return;
		const family = parts.length > 1 ? parts.pop()! : '';
		errorMsg = '';
		try {
			const c = await api<ContactDTO>('/contacts', 'POST', {
				name: { given: parts.join(' '), family, display: '' },
				stub: true,
				nudge: { enabled: false, intervalDays: null },
				employment: [{ companyId: company._id, role: phRole, from: null, to: null, ended: false, reportsTo: phReports[0] ?? null, dottedTo: [], level: '' }]
			});
			phName = '';
			phRole = '';
			phReports = [];
			await refreshAll();
			select(c._id);
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		}
	}
</script>

{#if org.nodes.size}
	<section class="block org-section">
		<div class="head">
			<h2>{t.org_chart}</h2>
			<button type="button" class={['m-btn', { primary: editing }]} aria-pressed={editing} onclick={() => ((editing = !editing), (selected = null))}>
				{editing ? t.org_done : t.org_edit}
			</button>
		</div>

		{#if !hasLines && !editing}<p class="m-muted hint">{t.org_empty}</p>{/if}

		<OrgChart {org} {lang} {editing} {selected} onselect={select} {nameOf} />

		{#if editing}
			<div class="panel m-card">
				{#if sel}
					<h3>{t.org_line_for} {contactName(sel)}</h3>
					<div class="m-grid">
						<EntityPicker
							id="org-reports"
							{items}
							bind:value={reports}
							bind:newName={reportsName}
							allowNew
							label={t.reports_to}
							placeholder={t.picker_people}
							removeLabel={t.remove}
							newLabel={t.placeholder_new}
							suggestLabel={t.q_suggestions}
							max={6}
						/>
						<EntityPicker
							id="org-dotted"
							{items}
							bind:value={dotted}
							multiple
							label={t.dotted_to}
							placeholder={t.picker_people}
							removeLabel={t.remove}
							suggestLabel={t.q_suggestions}
							max={6}
						/>
					</div>
					<fieldset class="level">
						<legend>{t.level}</legend>
						<span class="segmented" role="group">
							{#each LEVELS as lv (lv)}
								<button type="button" aria-pressed={level === lv} onclick={() => (level = level === lv ? '' : lv)}>{enumLabel(t, 'lvl_', lv)}</button>
							{/each}
						</span>
					</fieldset>
					<div class="actions">
						<button type="button" class="m-btn" onclick={() => (selected = null)}>{t.cancel}</button>
						<button type="button" class="m-btn primary" disabled={saving} onclick={saveLine}>{saving ? t.saving : t.save}</button>
					</div>
				{:else}
					<p class="m-muted">{t.org_select_hint}</p>
				{/if}

				<form class="placeholder" onsubmit={addPlaceholder}>
					<h3>{t.org_add_placeholder}</h3>
					<div class="m-grid">
						<label class="m-field"><span>{t.company_name}</span><input id="org-ph-name" bind:value={phName} placeholder={t.org_placeholder_name} required /></label>
						<label class="m-field"><span>{t.role}</span><input id="org-ph-role" bind:value={phRole} /></label>
						<EntityPicker
							id="org-ph-reports"
							{items}
							bind:value={phReports}
							label={t.reports_to}
							placeholder={t.picker_people}
							removeLabel={t.remove}
							suggestLabel={t.q_suggestions}
							max={4}
						/>
					</div>
					<div class="actions"><button type="submit" class="m-btn">+ {t.org_add_placeholder}</button></div>
				</form>
				{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
			</div>
		{/if}
	</section>
{/if}

<style>
	.org-section {
		margin-top: 2.25rem;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		margin-bottom: 0.9rem;
	}
	.head h2 {
		font-size: 1.35rem;
		margin: 0;
	}
	.hint {
		margin: 0 0 1rem;
	}
	.panel {
		margin-top: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
	}
	.panel h3 {
		font-size: 1.05rem;
		margin: 0;
	}
	.placeholder {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding-top: 0.9rem;
		border-top: 1px solid var(--color-border);
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}
	.level {
		border: none;
		margin: 0;
		padding: 0;
	}
	.level legend {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		font-weight: 500;
		padding: 0;
		margin-bottom: 0.25rem;
	}
	.segmented {
		display: inline-flex;
		flex-wrap: wrap;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-md);
		padding: 2px;
		gap: 2px;
	}
	.segmented button {
		border: none;
		background: none;
		color: var(--color-text-secondary);
		border-radius: calc(var(--radius-md) - 2px);
		padding: 0.35rem 0.65rem;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.segmented button:hover {
		color: var(--color-text-primary);
	}
	.segmented button[aria-pressed='true'] {
		background: var(--color-surface);
		color: var(--color-text-primary);
		box-shadow: var(--shadow-sm);
	}
</style>
