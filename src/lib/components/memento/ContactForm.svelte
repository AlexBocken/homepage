<script lang="ts">
	import Toggle from '#lib/components/Toggle.svelte';
	import FuzzyDateInput from './FuzzyDateInput.svelte';
	import TopicInput from './TopicInput.svelte';
	import EntityPicker, { type PickItem } from './EntityPicker.svelte';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import {
		AGE_RANGES,
		BUILDS,
		CHANNEL_KINDS,
		DATE_KINDS,
		GLASSES,
		HEIGHTS,
		LEVELS,
		LINK_KINDS,
		PROJECT_SIDES,
		RELATIONSHIP_TYPES,
		STATUSES,
		type AttributeDefDTO,
		type CompanyDTO,
		type ContactInput,
		type ProjectDTO,
		type ProjectSide
	} from '#lib/memento/types.ts';
	import type { FuzzyDate } from '#lib/memento/fuzzyDate.ts';

	let {
		initial,
		companies,
		projects = [],
		tagSuggestions = [],
		tagCounts = {},
		attributes,
		contactNames,
		selfId = null,
		lang,
		compact = false,
		submitLabel,
		onsubmit,
		oncancel
	}: {
		initial: ContactInput;
		companies: CompanyDTO[];
		projects?: ProjectDTO[];
		/** Tags already in use, for autocomplete. */
		tagSuggestions?: string[];
		tagCounts?: Record<string, number>;
		attributes: AttributeDefDTO[];
		contactNames: { _id: string; name: string; photo?: string | null; archived?: boolean }[];
		selfId?: string | null;
		lang: MementoLang;
		compact?: boolean;
		submitLabel: string;
		onsubmit: (input: ContactInput) => Promise<void>;
		oncancel?: () => void;
	} = $props();

	const t = $derived(m[lang]);
	const join = (a: string[]) => a.join(', ');
	const split = (s: string) =>
		s
			.split(',')
			.map((x) => x.trim())
			.filter(Boolean);

	// svelte-ignore state_referenced_locally
	const src = $state.snapshot(initial) as ContactInput;
	let f = $state(src);
	let aliases = $state(join(src.aliases));
	let tags = $state([...src.tags]);
	let nationality = $state(join(src.nationality));
	let languages = $state(join(src.languages));
	// A name passed in (quick add, vCard) that matches one of mine is that one.
	const fold = (s: string) => s.trim().toLocaleLowerCase();
	const companyByName = (n: string | undefined) =>
		n ? companies.find((c) => fold(c.name) === fold(n) || c.aliases.some((a) => fold(a) === fold(n))) : undefined;
	const projectByName = (n: string | undefined) => (n ? projects.find((p) => fold(p.name) === fold(n)) : undefined);
	let jobs = $state(
		src.employment.map((e) => ({
			// The company: one picked from mine, or a new name (created on save).
			companyIds: e.companyId ? [e.companyId] : companyByName(e.companyName) ? [companyByName(e.companyName)!._id] : ([] as string[]),
			newCompany: e.companyId || companyByName(e.companyName) ? '' : (e.companyName ?? ''),
			role: e.role,
			from: e.from as FuzzyDate | null,
			to: e.to as FuzzyDate | null,
			ended: e.ended,
			// Reporting line in this job: manager (or a new placeholder by name), dotted lines, level.
			reports: e.reportsTo ? [e.reportsTo] : ([] as string[]),
			reportsName: e.reportsToName ?? '',
			dotted: [...(e.dottedTo ?? [])],
			level: (e.level ?? '') as (typeof LEVELS)[number] | ''
		}))
	);
	let memberships = $state(
		src.projects.map((r) => ({
			// The project: one picked from mine, or a new name (created on save).
			projectIds: r.projectId ? [r.projectId] : projectByName(r.projectName) ? [projectByName(r.projectName)!._id] : ([] as string[]),
			newProject: r.projectId || projectByName(r.projectName) ? '' : (r.projectName ?? ''),
			role: r.role,
			side: r.side as ProjectSide
		}))
	);
	let introIds = $state<string[]>(src.met.introducedBy ? [src.met.introducedBy] : []);
	const personById = $derived(new Map(contactNames.map((c) => [c._id, c])));
	/** A new connection: someone picked in the add field, "works with" until changed. */
	function linksPicked(ids: string[]) {
		for (const id of ids) if (!f.links.some((l) => l.contactId === id)) f.links.push({ contactId: id, kind: 'works_with', note: '' });
	}
	let custom = $state<Record<string, string | string[]>>(Object.fromEntries(src.custom.map((c) => [c.defId, c.value])));
	let intervalText = $state(src.nudge.intervalDays ? String(src.nudge.intervalDays) : '');
	// svelte-ignore state_referenced_locally
	let expanded = $state(!compact);
	let saving = $state(false);
	let errorMsg = $state('');

	const others = $derived(contactNames.filter((c) => c._id !== selfId));
	const personItems = $derived<PickItem[]>(others.filter((c) => !c.archived).map((c) => ({ id: c._id, label: c.name, photo: c.photo ?? null })));

	function addJob() {
		jobs.push({ companyIds: [], newCompany: '', role: '', from: null, to: null, ended: false, reports: [], reportsName: '', dotted: [], level: '' });
	}
	function addMembership() {
		memberships.push({ projectIds: [], newProject: '', role: '', side: 'firm' });
	}
	/** Picking a known project: someone working at its client is on the client side. */
	function guessSide(row: (typeof memberships)[number]) {
		const p = projects.find((x) => x._id === row.projectIds[0]);
		if (!p?.clientId) return;
		if (jobs.some((j) => !j.ended && j.companyIds[0] === p.clientId)) row.side = 'client';
	}
	const companyItems = $derived<PickItem[]>(
		[...companies].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ id: c._id, label: c.name, sub: c.industry || undefined, company: c }))
	);
	const projectItems = $derived<PickItem[]>(
		projects.map((p) => {
			const client = p.clientId ? companies.find((c) => c._id === p.clientId) : null;
			return { id: p._id, label: p.name, sub: client?.name, company: client ?? null };
		})
	);
	function addChannel() {
		f.channels.push({ kind: 'email', value: '', label: '' });
	}
	function addDate() {
		f.dates.push({ kind: 'birthday', label: '', month: 1, day: 1, year: null });
	}
	function toggleMulti(defId: string, opt: string) {
		const cur = Array.isArray(custom[defId]) ? (custom[defId] as string[]) : [];
		custom[defId] = cur.includes(opt) ? cur.filter((o) => o !== opt) : [...cur, opt];
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		errorMsg = '';
		saving = true;
		const input: ContactInput = {
			...$state.snapshot(f),
			aliases: split(aliases),
			tags,
			nationality: split(nationality),
			languages: split(languages),
			employment: jobs
				.filter((j) => j.companyIds.length || j.newCompany.trim())
				.map((j) => ({
					// A picked company by id; a typed one by name (the server matches
					// it against my companies or creates it).
					...(j.companyIds[0] ? { companyId: j.companyIds[0] } : { companyName: j.newCompany.trim() }),
					role: j.role,
					from: j.from,
					to: j.to,
					ended: j.ended || !!j.to,
					reportsTo: j.reports[0] ?? null,
					reportsToName: j.reports.length ? '' : j.reportsName.trim(),
					dottedTo: j.dotted,
					level: j.level
				})),
			met: { ...$state.snapshot(f.met), introducedBy: introIds[0] ?? null },
			projects: memberships
				.filter((r) => r.projectIds.length || r.newProject.trim())
				.map((r) => ({
					...(r.projectIds[0] ? { projectId: r.projectIds[0] } : { projectName: r.newProject.trim() }),
					role: r.role,
					side: r.side
				})),
			custom: Object.entries(custom)
				.filter(([, v]) => (Array.isArray(v) ? v.length : v))
				.map(([defId, value]) => ({ defId, value })),
			nudge: { enabled: f.nudge.enabled, intervalDays: intervalText ? Number(intervalText) : null }
		};
		try {
			await onsubmit(input);
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : t.error_generic;
		} finally {
			saving = false;
		}
	}
</script>


<form class="contact-form" onsubmit={submit}>
	<section class="m-fs">
		<header><h2>{t.g_basics}</h2><p>{t.hint_basics}</p></header>
		<div class="m-fs-body">
		<div class="m-grid">
			<label class="m-field"><span>{t.given_name}</span><input id="given" bind:value={f.name.given} autocomplete="off" /></label>
			<label class="m-field"><span>{t.family_name}</span><input id="family" bind:value={f.name.family} autocomplete="off" /></label>
		</div>
		<div class="m-grid gap-top">
			<TopicInput
				id="tags"
				bind:value={tags}
				suggestions={tagSuggestions}
				counts={tagCounts}
				label={t.tags}
				placeholder={t.comma_hint}
				removeLabel={t.remove}
				moreLabel={t.more_tags}
				suggestLabel={t.q_suggestions}
			/>
			<label class="m-field">
				<span>{t.recognise_by}</span>
				<input id="recognise" bind:value={f.appearance.recogniseBy} placeholder={t.recognise_by_hint} />
			</label>
		</div>
	</div>
	</section>

	<section class="m-fs">
		<header><h2>{t.g_work}</h2><p>{t.hint_work}</p></header>
		<div class="m-fs-body">
		{#each jobs as job, i (i)}
			<div class="job">
				<div class="m-grid">
					<EntityPicker
						id="job-{i}-company"
						items={companyItems}
						bind:value={job.companyIds}
						bind:newName={job.newCompany}
						allowNew
						label={t.company}
						placeholder={t.picker_company}
						removeLabel={t.remove}
						newLabel={t.picker_new}
						suggestLabel={t.q_suggestions}
						max={6}
					/>
					<label class="m-field"><span>{t.role}</span><input class="job-role" bind:value={job.role} /></label>
				</div>
				<div class="m-grid gap-top">
					<EntityPicker
						id="job-{i}-reports"
						items={personItems}
						bind:value={job.reports}
						bind:newName={job.reportsName}
						allowNew
						label={t.reports_to}
						placeholder={t.picker_people}
						removeLabel={t.remove}
						newLabel={t.placeholder_new}
						suggestLabel={t.q_suggestions}
						max={6}
					/>
					<fieldset class="level">
						<legend>{t.level}</legend>
						<span class="segmented" role="group">
							{#each LEVELS as lv (lv)}
								<button type="button" aria-pressed={job.level === lv} onclick={() => (job.level = job.level === lv ? '' : lv)}>{enumLabel(t, 'lvl_', lv)}</button>
							{/each}
						</span>
					</fieldset>
				</div>
				{#if expanded}
					<div class="gap-top">
						<EntityPicker
							id="job-{i}-dotted"
							items={personItems}
							bind:value={job.dotted}
							multiple
							label={t.dotted_to}
							placeholder={t.picker_people}
							removeLabel={t.remove}
							suggestLabel={t.q_suggestions}
							max={6}
						/>
					</div>
					<div class="m-grid gap-top">
						<FuzzyDateInput bind:value={job.from} {lang} label={t.from} />
						<FuzzyDateInput bind:value={job.to} {lang} label={t.to} />
					</div>
					<div class="m-row gap-top">
						<Toggle bind:checked={job.ended} label={t.ended} />
					</div>
				{/if}
				<button type="button" class="m-btn danger small" onclick={() => jobs.splice(i, 1)}>{t.remove}</button>
			</div>
		{/each}
		<button type="button" class="m-btn" onclick={addJob}>+ {t.add_job}</button>
	</div>
	</section>

	<section class="m-fs">
		<header><h2>{t.g_projects}</h2><p>{t.hint_projects}</p></header>
		<div class="m-fs-body">
		{#each memberships as row, i (i)}
			<div class="job">
				<div class="m-grid">
					<EntityPicker
						id="project-{i}"
						items={projectItems}
						bind:value={row.projectIds}
						bind:newName={row.newProject}
						allowNew
						onchange={() => guessSide(row)}
						label={t.project}
						placeholder={t.picker_project}
						removeLabel={t.remove}
						newLabel={t.picker_new}
						suggestLabel={t.q_suggestions}
						max={6}
					/>
					<label class="m-field"><span>{t.project_role}</span><input class="project-role" bind:value={row.role} /></label>
					<fieldset class="level">
						<legend>{t.side}</legend>
						<span class="segmented project-side" role="group">
							{#each PROJECT_SIDES as v (v)}
								<button type="button" aria-pressed={row.side === v} onclick={() => (row.side = v)}>{enumLabel(t, 'side_', v)}</button>
							{/each}
						</span>
					</fieldset>
				</div>
				<button type="button" class="m-btn danger small" onclick={() => memberships.splice(i, 1)}>{t.remove}</button>
			</div>
		{/each}
		<button type="button" class="m-btn" onclick={addMembership}>+ {t.add_project}</button>
	</div>
	</section>

	<section class="m-fs">
		<header><h2>{t.g_met}</h2><p>{t.hint_met}</p></header>
		<div class="m-fs-body">
		<div class="m-grid">
			<FuzzyDateInput bind:value={f.met.date} {lang} label={t.met_date} />
			<label class="m-field"><span>{t.met_place}</span><input id="met-place" bind:value={f.met.place} /></label>
			<label class="m-field"><span>{t.met_occasion}</span><input id="met-occasion" bind:value={f.met.occasion} /></label>
			<EntityPicker
				id="met-introduced"
				items={personItems}
				bind:value={introIds}
				label={t.introduced_by}
				placeholder={t.picker_people}
				removeLabel={t.remove}
				suggestLabel={t.q_suggestions}
				max={5}
			/>
		</div>
	</div>
	</section>

	{#if !expanded}
		<button type="button" class="m-btn expand" onclick={() => (expanded = true)}>{t.more_details}</button>
	{:else}
		<section class="m-fs">
			<header><h2>{t.g_links}</h2><p>{t.hint_links}</p></header>
			<div class="m-fs-body">
				<EntityPicker
					id="links-add"
					items={personItems}
					value={f.links.map((l) => l.contactId)}
					multiple
					showChosen={false}
					onchange={linksPicked}
					label={t.links_add}
					placeholder={t.picker_people}
					removeLabel={t.remove}
					suggestLabel={t.q_suggestions}
					max={5}
				/>
				{#if f.links.length}
					<ul class="link-rows">
						{#each f.links as l, i (l.contactId)}
							{@const p = personById.get(l.contactId)}
							<li>
								<span class="who">{p?.name ?? '?'}</span>
								<span class="segmented" role="group" aria-label="{t.link_kind} {p?.name ?? ''}">
									{#each LINK_KINDS as k (k)}
										<button type="button" aria-pressed={l.kind === k} onclick={() => (l.kind = k)}>{enumLabel(t, 'lk_', k)}</button>
									{/each}
								</span>
								<input class="link-note" bind:value={l.note} placeholder={t.link_note} aria-label="{t.link_note} {p?.name ?? ''}" />
								<button type="button" class="m-btn icon danger" aria-label="{t.remove} {p?.name ?? ''}" onclick={() => f.links.splice(i, 1)}>×</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</section>

		<section class="m-fs">
			<header><h2>{t.g_attributes}</h2><p>{t.hint_attributes}</p></header>
			<div class="m-fs-body">
			<div class="m-grid">
				<label class="m-field"><span>{t.display_name}</span><input bind:value={f.name.display} placeholder={t.display_name_hint} /></label>
				<label class="m-field"><span>{t.aliases}</span><input bind:value={aliases} placeholder={t.comma_hint} /></label>
				<label class="m-field"><span>{t.pronunciation}</span><input bind:value={f.pronunciation} /></label>
				<label class="m-field">
					<span>{t.relationship}</span>
					<select id="relationship" bind:value={f.relationshipType}>
						<option value="">—</option>
						{#each RELATIONSHIP_TYPES as r (r)}<option value={r}>{enumLabel(t, 'rel_', r)}</option>{/each}
					</select>
				</label>
				<label class="m-field">
					<span>{t.closeness}</span>
					<select bind:value={f.closeness}>
						<option value={null}>—</option>
						{#each [1, 2, 3, 4, 5] as n (n)}<option value={n}>{'●'.repeat(n)}{'○'.repeat(5 - n)}</option>{/each}
					</select>
				</label>
				<label class="m-field">
					<span>{t.status}</span>
					<select bind:value={f.status}>
						<option value="">—</option>
						{#each STATUSES as s (s)}<option value={s}>{enumLabel(t, 'status_', s)}</option>{/each}
					</select>
				</label>
				<label class="m-field"><span>{t.city}</span><input bind:value={f.location.city} /></label>
				<label class="m-field"><span>{t.country}</span><input id="country" bind:value={f.location.country} /></label>
				<label class="m-field"><span>{t.nationality}</span><input id="nationality" bind:value={nationality} placeholder={t.comma_hint} /></label>
				<label class="m-field"><span>{t.languages}</span><input bind:value={languages} placeholder={t.comma_hint} /></label>
				<label class="m-field"><span>{t.linkedin}</span><input type="url" bind:value={f.linkedinUrl} placeholder="https://www.linkedin.com/in/…" /></label>
			</div>
		</div>
	</section>

		<section class="m-fs">
			<header><h2>{t.g_appearance}</h2><p>{t.hint_appearance}</p></header>
			<div class="m-fs-body">
			<div class="m-grid">
				<label class="m-field">
					<span>{t.age_range}</span>
					<select bind:value={f.appearance.ageRange}>
						<option value="">—</option>
						{#each AGE_RANGES as v (v)}<option value={v}>{enumLabel(t, 'age_', v)}</option>{/each}
					</select>
				</label>
				<label class="m-field">
					<span>{t.height}</span>
					<select bind:value={f.appearance.height}>
						<option value="">—</option>
						{#each HEIGHTS as v (v)}<option value={v}>{enumLabel(t, 'h_', v)}</option>{/each}
					</select>
				</label>
				<label class="m-field">
					<span>{t.build}</span>
					<select bind:value={f.appearance.build}>
						<option value="">—</option>
						{#each BUILDS as v (v)}<option value={v}>{enumLabel(t, 'b_', v)}</option>{/each}
					</select>
				</label>
				<label class="m-field">
					<span>{t.glasses}</span>
					<select bind:value={f.appearance.glasses}>
						<option value="">—</option>
						{#each GLASSES as v (v)}<option value={v}>{enumLabel(t, 'gl_', v)}</option>{/each}
					</select>
				</label>
				<label class="m-field"><span>{t.hair}</span><input bind:value={f.appearance.hair} /></label>
				<label class="m-field"><span>{t.eyes}</span><input bind:value={f.appearance.eyes} /></label>
				<label class="m-field"><span>{t.facial_hair}</span><input bind:value={f.appearance.facialHair} /></label>
			</div>
		</div>
	</section>

		<section class="m-fs">
			<header><h2>{t.g_channels}</h2><p>{t.hint_channels}</p></header>
			<div class="m-fs-body">
			{#each f.channels as ch, i (i)}
				<div class="m-row line">
					<select bind:value={ch.kind} class="narrow" aria-label={t.ch_email}>
						{#each CHANNEL_KINDS as k (k)}<option value={k}>{enumLabel(t, 'ch_', k)}</option>{/each}
					</select>
					<input bind:value={ch.value} placeholder={t.value} aria-label={t.value} class="grow" />
					<input bind:value={ch.label} placeholder={t.channel_label} aria-label={t.channel_label} class="narrow" />
					<button type="button" class="m-btn icon danger" onclick={() => f.channels.splice(i, 1)} aria-label={t.remove}>×</button>
				</div>
			{/each}
			<button type="button" class="m-btn" onclick={addChannel}>+ {t.add_channel}</button>
		</div>
	</section>

		<section class="m-fs">
			<header><h2>{t.g_dates}</h2><p>{t.hint_dates}</p></header>
			<div class="m-fs-body">
			{#each f.dates as d, i (i)}
				<div class="m-row line">
					<select bind:value={d.kind} class="narrow" aria-label={t.label}>
						{#each DATE_KINDS as k (k)}<option value={k}>{enumLabel(t, 'dk_', k)}</option>{/each}
					</select>
					<input type="number" min="1" max="31" bind:value={d.day} aria-label={t.day} placeholder={t.day} class="tiny" />
					<input type="number" min="1" max="12" bind:value={d.month} aria-label={t.month} placeholder={t.month} class="tiny" />
					<input type="number" min="1900" max="2200" bind:value={d.year} aria-label={t.year_optional} placeholder={t.year_optional} class="small-num" />
					<input bind:value={d.label} placeholder={t.label} aria-label={t.label} class="grow" />
					<button type="button" class="m-btn icon danger" onclick={() => f.dates.splice(i, 1)} aria-label={t.remove}>×</button>
				</div>
			{/each}
			<button type="button" class="m-btn" onclick={addDate}>+ {t.add_date}</button>
		</div>
	</section>

		{#if attributes.length}
			<section class="m-fs">
				<header><h2>{t.g_custom}</h2><p>{t.hint_custom}</p></header>
				<div class="m-fs-body">
				<div class="m-grid">
					{#each attributes as a (a._id)}
						{#if a.kind === 'text'}
							<label class="m-field"><span>{a.label}</span><input bind:value={custom[a._id]} /></label>
						{:else if a.kind === 'select'}
							<label class="m-field">
								<span>{a.label}</span>
								<select bind:value={custom[a._id]}>
									<option value="">—</option>
									{#each a.options as o (o)}<option value={o}>{o}</option>{/each}
								</select>
							</label>
						{:else}
							<fieldset class="m-field multi">
								<legend class="m-label">{a.label}</legend>
								<div class="chips">
									{#each a.options as o (o)}
										<button
											type="button"
											class={['chip', { on: Array.isArray(custom[a._id]) && (custom[a._id] as string[]).includes(o) }]}
											onclick={() => toggleMulti(a._id, o)}>{o}</button
										>
									{/each}
								</div>
							</fieldset>
						{/if}
					{/each}
				</div>
			</div>
	</section>
		{/if}

		<section class="m-fs">
			<header><h2>{t.g_notes}</h2><p>{t.hint_notes}</p></header>
			<div class="m-fs-body">
			<textarea id="notes" bind:value={f.notes} placeholder={t.notes_hint} rows="6"></textarea>
		</div>
	</section>

		<section class="m-fs">
			<header><h2>{t.g_reconnect}</h2><p>{t.hint_reconnect}</p></header>
			<div class="m-fs-body">
			<div class="m-row">
				<Toggle bind:checked={f.nudge.enabled} label={t.nudge_enabled} />
			</div>
			{#if f.nudge.enabled}
				<label class="m-field gap-top interval">
					<span>{t.nudge_interval}</span>
					<input type="number" min="1" max="3650" bind:value={intervalText} />
					<span class="m-hint">{t.nudge_interval_hint}</span>
				</label>
			{/if}
			<div class="m-row gap-top">
				<Toggle bind:checked={f.archived} label={t.archived} />
			</div>
			<div class="m-row gap-top">
				<Toggle bind:checked={f.stub} label={t.stub_toggle} />
			</div>
		</div>
	</section>
	{/if}

	{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}

	<div class="actions">
		{#if oncancel}<button type="button" class="m-btn" onclick={oncancel}>{t.cancel}</button>{/if}
		<button type="submit" class="m-btn primary" disabled={saving}>{saving ? t.saving : submitLabel}</button>
	</div>
</form>

<style>
	.contact-form {
		display: flex;
		flex-direction: column;
	}
	.gap-top {
		margin-top: 0.75rem;
	}
	.job {
		padding-bottom: 0.75rem;
		margin-bottom: 0.75rem;
		border-bottom: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.job > :global(*) {
		width: 100%;
	}
	.job > .m-btn {
		width: auto;
	}
	.small {
		font-size: 0.8rem;
		padding: 0.25rem 0.7rem;
	}
	.line {
		margin-bottom: 0.5rem;
		align-items: center;
	}
	.line .narrow {
		width: 9rem;
		flex: 0 1 9rem;
	}
	.line .grow {
		flex: 1 1 10rem;
		width: auto;
	}
	.line .tiny {
		width: 4.5rem;
		flex: 0 0 4.5rem;
	}
	.line .small-num {
		width: 7.5rem;
		flex: 0 0 7.5rem;
	}
	.link-rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.link-rows li {
		display: grid;
		grid-template-columns: minmax(8rem, 1fr) auto minmax(8rem, 1fr) auto;
		gap: 0.5rem;
		align-items: center;
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	@media (max-width: 720px) {
		.link-rows li {
			grid-template-columns: 1fr auto;
		}
		.link-rows .segmented,
		.link-rows .link-note {
			grid-column: 1 / -1;
		}
	}
	.level {
		border: none;
		margin: 0;
		padding: 0;
		min-width: 0;
	}
	.level legend {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		font-weight: 500;
		padding: 0;
		margin-bottom: 0.25rem;
	}
	/* One of a few: a segmented control, as in the project form. */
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
	.interval {
		max-width: 16rem;
	}
	.expand {
		align-self: flex-start;
		margin-top: 1.25rem;
	}
	.multi {
		border: none;
		padding: 0;
		margin: 0;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.chip {
		border: 1px solid var(--color-border);
		background: var(--color-bg-tertiary);
		color: var(--color-text-primary);
		border-radius: var(--radius-pill);
		padding: 0.2rem 0.65rem;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
		transition: scale var(--transition-fast);
	}
	.chip:hover {
		scale: 1.05;
	}
	.chip.on {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--color-text-on-primary);
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
</style>
