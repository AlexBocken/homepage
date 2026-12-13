<script lang="ts">
	import { tick } from 'svelte';
	import SearchIcon from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import { m, enumLabel, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { lex, suggest, type FieldDef, type QuerySchema, type QueryWarning, type Suggestion, type Vocab } from '#lib/memento/query.ts';
	import { tagStyle } from '#lib/memento/types.ts';
	import CompanyMark from './CompanyMark.svelte';

	/**
	 * The Memento search box. The query is drawn twice: a transparent input on
	 * top (caret, selection, typing) and a highlighted copy underneath, so
	 * fields, operators, #tags and exclusions read at a glance. Suggestions
	 * follow the token under the caret; the help panel lists every field.
	 */
	let {
		value = $bindable(''),
		vocab,
		warnings = [],
		schema,
		lang,
		placeholder = ''
	}: { value?: string; vocab: Vocab; warnings?: QueryWarning[]; schema: QuerySchema; lang: MementoLang; placeholder?: string } = $props();

	const t = $derived(m[lang]);
	const tt = $derived(t as Record<string, string>);
	// A field's description: list-specific first (`qf_project_status`), then shared.
	const describe = (key: string) => tt[`qf_${schema.entity}_${key}`] ?? tt[`qf_${key}`] ?? '';
	const tagKey = $derived(schema.fields.find((f) => f.key === 'tag' || f.aliases.includes('tag'))?.key);
	const ph = $derived(placeholder || t.q_placeholder);
	const valueLabel = (def: FieldDef, v: string) => enumLabel(t, def.labelPrefix ?? '', v);

	let input = $state<HTMLInputElement>();
	let mirror = $state<HTMLDivElement>();
	let caret = $state(0);
	let focused = $state(false);
	let dismissed = $state(false);
	let active = $state(0);
	let helpOpen = $state(false);

	const result = $derived(focused && !dismissed ? suggest(value, caret, schema, vocab, describe, valueLabel) : null);
	const items = $derived(result?.items ?? []);
	const open = $derived(items.length > 0);

	// Highlighted copy of the query.
	type Piece = { text: string; cls: string; style?: string };
	const pieces = $derived.by((): Piece[] => {
		const out: Piece[] = [];
		let at = 0;
		const gap = (to: number) => {
			if (to > at) out.push({ text: value.slice(at, to), cls: '' });
		};
		for (const tk of lex(value)) {
			gap(tk.start);
			const text = value.slice(tk.start, tk.end);
			if (tk.t === 'or' || (tk.t === 'not' && text !== '-')) out.push({ text, cls: 'kw' });
			else if (tk.t === 'not') out.push({ text, cls: 'neg' });
			else if (tk.t === '(' || tk.t === ')') out.push({ text, cls: 'paren' });
			else if (text.startsWith('#')) out.push({ text, cls: 'tag', style: tagStyle(text.slice(1)) });
			else {
				const mt = /^([\p{L}\p{N}_]+)(:>=|:<=|:>|:<|>=|<=|:|>|<|=)(.*)$/su.exec(text);
				if (mt) {
					out.push({ text: mt[1], cls: 'fname' });
					out.push({ text: mt[2], cls: 'op' });
					if (mt[3]) out.push({ text: mt[3], cls: mt[3].startsWith('"') ? 'value quoted' : 'value' });
				} else out.push({ text, cls: text.startsWith('"') ? 'quoted' : '' });
			}
			at = tk.end;
		}
		gap(value.length);
		return out;
	});

	function syncCaret() {
		caret = input?.selectionStart ?? value.length;
		if (mirror && input) mirror.scrollLeft = input.scrollLeft;
	}
	function oninput() {
		dismissed = false;
		active = 0;
		syncCaret();
	}

	async function accept(s: Suggestion) {
		if (!result) return;
		const next = value.slice(0, result.from) + s.insert + value.slice(result.to).replace(/^\s+/, s.insert.endsWith(' ') ? '' : ' ');
		const pos = result.from + s.insert.length;
		value = next;
		await tick();
		input?.focus();
		input?.setSelectionRange(pos, pos);
		caret = pos;
		active = 0;
		dismissed = !s.more;
		syncCaret();
	}

	function onkeydown(e: KeyboardEvent) {
		if (!open) {
			if (e.key === 'ArrowDown' && focused) {
				dismissed = false;
				syncCaret();
			}
			if (e.key === 'Escape' && helpOpen) helpOpen = false;
			return;
		}
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			active = (active + 1) % items.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			active = (active - 1 + items.length) % items.length;
		} else if (e.key === 'Enter' || e.key === 'Tab') {
			e.preventDefault();
			accept(items[active] ?? items[0]);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			dismissed = true;
		}
	}

	async function clear() {
		value = '';
		await tick();
		input?.focus();
		syncCaret();
	}

	async function insertExample(ex: string) {
		value = value.trim() ? `${value.trim()} ${ex}` : ex;
		await tick();
		input?.focus();
		input?.setSelectionRange(value.length, value.length);
		syncCaret();
		dismissed = true;
	}

	const examples = $derived(schema.examples.map(([ex, key]) => [ex, tt[key] ?? ''] as const));
	const warnLabel = (w: QueryWarning) =>
		w.kind === 'unknown_field' ? t.q_warn_unknown_field : w.kind === 'bad_value' ? t.q_warn_bad_value : t.q_warn_unbalanced;
</script>

<div class="qbox">
	<div class={['shell', { open }]}>
		<SearchIcon size={18} class="lead" aria-hidden="true" />
		<div class="stack">
			<div class="mirror" bind:this={mirror} aria-hidden="true">
				{#each pieces as p, i (i)}<span class={p.cls} style={p.style}>{p.text}</span>{/each}{#if !value}<span class="ph">{ph}</span>{/if}
			</div>
			<input
				id="memento-q"
				bind:this={input}
				bind:value
				type="text"
				role="combobox"
				aria-label={ph}
				aria-expanded={open}
				aria-controls="memento-q-list"
				aria-autocomplete="list"
				aria-activedescendant={open ? `memento-q-opt-${active}` : undefined}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				{oninput}
				{onkeydown}
				onkeyup={(e) => (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') && syncCaret()}
				onclick={() => {
					dismissed = false;
					syncCaret();
				}}
				onscroll={syncCaret}
				onfocus={() => {
					focused = true;
					syncCaret();
				}}
				onblur={() => (focused = false)}
			/>
		</div>
		{#if value}
			<button type="button" class="icon-btn" aria-label={t.remove} title={t.remove} onclick={clear}>
				<X size={16} />
			</button>
		{/if}
		<button
			type="button"
			class={['icon-btn', { on: helpOpen }]}
			aria-expanded={helpOpen}
			aria-controls="memento-q-help"
			aria-label={helpOpen ? t.q_help_close : t.q_help}
			title={t.q_help}
			onclick={() => (helpOpen = !helpOpen)}
		>
			<CircleHelp size={18} />
		</button>
	</div>

	{#if open}
		<ul id="memento-q-list" class="suggestions" role="listbox" aria-label={t.q_suggestions}>
			{#each items as s, i (s.insert + i)}
				<li
					id="memento-q-opt-{i}"
					role="option"
					aria-selected={i === active}
					class={{ active: i === active }}
					onpointerdown={(e) => {
						e.preventDefault();
						accept(s);
					}}
					onpointerenter={() => (active = i)}
				>
					{#if s.kind === 'tag'}<span class="swatch hued" style={tagStyle(s.label.replace(/^#|^[a-z]+:/, ''))}></span>{/if}
					<span class={['label', `k-${s.kind}`]}
						>{#if s.company}<CompanyMark company={vocab.marks?.[s.company]} size="1.35em" />{/if}{s.label}</span
					>
					{#if s.detail}<span class="detail">{s.detail}</span>{/if}
				</li>
			{/each}
			<li class="hint" role="presentation">{t.q_hint}</li>
		</ul>
	{/if}

	{#if warnings.length}
		<p class="warnings" role="status">
			{#each warnings as w, i (i)}<span>{warnLabel(w)} <code>{w.text}</code></span>{/each}
		</p>
	{/if}

	{#if helpOpen}
		<section id="memento-q-help" class="help" aria-label={t.q_help}>
			<div class="col">
				<h2>{t.q_syntax}</h2>
				<dl class="examples">
					{#each examples as [ex, what] (ex)}
						<div>
							<dt><button type="button" class="ex" onclick={() => insertExample(ex.replace(/\s{2,}/g, ' '))} title={t.q_insert}><code>{ex}</code></button></dt>
							<dd>{what}</dd>
						</div>
					{/each}
				</dl>
				{#if schema.entity === 'contact'}<p class="note">{t.q_project_note}</p>{/if}
			</div>
			<div class="col">
				<h2>{t.q_fields}</h2>
				<dl class="fields">
					{#each schema.fields as f (f.key)}
						<div>
							<dt>
								<button type="button" class="ex" onclick={() => insertExample(f.key === tagKey ? '#' : `${f.key}:`)} title={t.q_insert}>
									<code><span class="fname">{f.key === tagKey ? '#' : f.key}</span>{f.key === tagKey ? '' : ':'}</code>
								</button>
								{#if f.aliases.length}<span class="aliases">{f.aliases.join(' ')}</span>{/if}
							</dt>
							<dd>{describe(f.key)}</dd>
						</div>
					{/each}
				</dl>
				{#if schema.custom && vocab.custom.length}
					<h2 class="sub">{t.q_custom_fields}</h2>
					<dl class="fields">
						{#each vocab.custom as cu (cu.slug)}
							<div>
								<dt>
									<button type="button" class="ex" onclick={() => insertExample(`${cu.slug}:`)} title={t.q_insert}>
										<code><span class="fname">{cu.slug}</span>:</code>
									</button>
								</dt>
								<dd>{cu.label}</dd>
							</div>
						{/each}
					</dl>
				{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	.qbox {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	.shell {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0 0.4rem 0 0.9rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		box-shadow: var(--shadow-sm);
		transition: box-shadow var(--transition-fast);
	}
	.shell:focus-within {
		box-shadow: var(--shadow-md);
		border-color: var(--color-primary);
	}
	.shell :global(.lead) {
		color: var(--color-text-secondary);
		flex: 0 0 auto;
	}
	/* Input and its highlighted twin share one box, font and padding. */
	.stack {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	/* Identical box metrics for both, or the highlight drifts from the caret.
	   The input rule is scoped under .memento to beat the shared input style. */
	.stack {
		--q-pad: 0.7rem 0.25rem;
	}
	.mirror,
	:global(.memento) .stack input {
		font: inherit;
		font-size: 1rem;
		letter-spacing: normal;
		padding: var(--q-pad);
		margin: 0;
		border: none;
		white-space: pre;
		line-height: 1.4;
		box-sizing: border-box;
	}
	.mirror {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		color: var(--color-text-primary);
	}
	:global(.memento) .stack input {
		position: relative;
		width: 100%;
		background: transparent;
		color: transparent;
		caret-color: var(--color-text-primary);
		border: none;
		border-radius: 0;
		outline: none;
	}
	.stack input::selection {
		background: color-mix(in srgb, var(--color-primary) 30%, transparent);
		color: transparent;
	}
	.ph {
		color: var(--color-text-tertiary);
	}
	.fname {
		color: var(--color-primary);
		font-weight: 600;
	}
	.op {
		color: var(--color-text-tertiary);
	}
	.value {
		color: var(--color-text-primary);
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, var(--color-primary) 45%, transparent);
		text-underline-offset: 0.2em;
	}
	.quoted {
		font-style: italic;
	}
	.neg {
		color: var(--red);
		font-weight: 700;
	}
	.kw {
		color: var(--nord15);
		font-weight: 700;
	}
	.paren {
		color: var(--color-text-tertiary);
		font-weight: 700;
	}
	.mirror .tag {
		color: var(--tag-fg);
		font-weight: 600;
	}

	.icon-btn {
		flex: 0 0 auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--color-text-secondary);
		cursor: pointer;
	}
	.icon-btn:hover,
	.icon-btn.on {
		background: var(--color-bg-elevated);
		color: var(--color-text-primary);
	}

	.suggestions {
		position: absolute;
		z-index: 20;
		left: 0;
		right: 0;
		top: calc(100% + 0.35rem);
		list-style: none;
		margin: 0;
		padding: 0.3rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-lg);
		max-height: 22rem;
		overflow-y: auto;
	}
	.suggestions li {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		padding: 0.45rem 0.65rem;
		border-radius: var(--radius-md);
		cursor: pointer;
	}
	.suggestions li.active {
		background: var(--color-bg-elevated);
	}
	.suggestions .label {
		font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
		font-size: 0.9rem;
		white-space: nowrap;
	}
	.suggestions .label.k-field {
		color: var(--color-primary);
		font-weight: 600;
	}
	.suggestions .detail {
		font-size: 0.82rem;
		color: var(--color-text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.swatch {
		align-self: center;
		width: 0.65rem;
		height: 0.65rem;
		border-radius: 50%;
		flex: 0 0 auto;
		background: var(--tag-solid);
	}
	.suggestions li.hint {
		cursor: default;
		font-size: 0.78rem;
		color: var(--color-text-tertiary);
		border-top: 1px solid var(--color-border);
		border-radius: 0;
		margin-top: 0.2rem;
		padding-top: 0.5rem;
	}

	.warnings {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 1rem;
		margin: 0.45rem 0 0 1rem;
		font-size: 0.82rem;
		color: var(--orange);
	}
	code {
		font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
		font-size: 0.88em;
	}

	.help {
		margin-top: 0.75rem;
		padding: 1rem 1.2rem;
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-sm);
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem 2.5rem;
	}
	@media (max-width: 760px) {
		.help {
			grid-template-columns: 1fr;
		}
	}
	.help h2 {
		font-size: 1.05rem;
		margin: 0 0 0.6rem;
	}
	.help h2.sub {
		margin-top: 1rem;
	}
	.help dl {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.help dl > div {
		display: grid;
		grid-template-columns: minmax(9rem, auto) 1fr;
		gap: 0.75rem;
		align-items: baseline;
		padding: 0.2rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.help dt {
		display: flex;
		gap: 0.4rem;
		align-items: baseline;
		flex-wrap: wrap;
	}
	.help dd {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
		line-height: 1.4;
	}
	.ex {
		border: none;
		background: var(--color-bg-tertiary);
		color: var(--color-text-primary);
		border-radius: var(--radius-sm);
		padding: 0.1rem 0.4rem;
		cursor: pointer;
		font: inherit;
		text-align: left;
	}
	.ex:hover {
		background: var(--color-bg-elevated);
	}
	.aliases {
		font-size: 0.75rem;
		color: var(--color-text-tertiary);
	}
	.note {
		margin: 0.75rem 0 0;
		font-size: 0.82rem;
		color: var(--color-text-secondary);
	}
	@media (prefers-reduced-motion: reduce) {
		.shell {
			transition: none;
		}
	}
</style>
