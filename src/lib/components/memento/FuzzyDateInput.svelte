<script lang="ts">
	import DatePicker from '#lib/components/DatePicker.svelte';
	import { fuzzyFromInput, fuzzyToInput, PRECISIONS, type DatePrecision, type FuzzyDate } from '#lib/memento/fuzzyDate.ts';
	import { m, type MementoLang } from '#lib/js/mementoI18n.ts';

	let {
		value = $bindable(null),
		lang,
		label = '',
		id = ''
	}: { value?: FuzzyDate | null; lang: MementoLang; label?: string; id?: string } = $props();

	const t = $derived(m[lang]);
	const init = fuzzyToInput(value);
	let precision = $state<DatePrecision>(init.precision);
	let a = $state(init.a);
	let b = $state(init.b);

	function commit() {
		value = fuzzyFromInput(precision, a, b);
	}
	function setPrecision(p: DatePrecision) {
		// Carry the year/month over so switching precision doesn't lose input.
		const base = value?.start ?? '';
		precision = p;
		a = p === 'year' ? base.slice(0, 4) : p === 'month' ? base.slice(0, 7) : base;
		b = p === 'range' ? (value?.end ?? '') : '';
		commit();
	}
	function clear() {
		a = '';
		b = '';
		commit();
	}
</script>

<div class="fuzzy">
	{#if label}<span class="m-label">{label}</span>{/if}
	<div class="row">
		<select
			aria-label={label ? `${label} – precision` : 'precision'}
			value={precision}
			onchange={(e) => setPrecision((e.currentTarget as HTMLSelectElement).value as DatePrecision)}
		>
			{#each PRECISIONS as p (p)}
				<option value={p}>{t[`precision_${p}`]}</option>
			{/each}
		</select>
		{#if precision === 'day' || precision === 'range'}
			<div class="picker"><DatePicker bind:value={a} {lang} onchange={commit} /></div>
			{#if precision === 'range'}
				<span class="dash">–</span>
				<div class="picker"><DatePicker bind:value={b} {lang} min={a} onchange={commit} /></div>
			{/if}
		{:else if precision === 'month'}
			<input {id} type="month" bind:value={a} oninput={commit} aria-label={label} />
		{:else}
			<input {id} type="number" min="1900" max="2200" placeholder="2025" bind:value={a} oninput={commit} aria-label={label} />
		{/if}
		{#if value}
			<button type="button" class="m-btn icon" onclick={clear} aria-label={t.remove} title={t.remove}>×</button>
		{/if}
	</div>
</div>

<style>
	.fuzzy {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}
	.row {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.row select {
		width: auto;
		flex: 0 0 auto;
	}
	.row input {
		flex: 1 1 8rem;
	}
	.picker {
		flex: 1 1 9rem;
		min-width: 0;
	}
	.dash {
		color: var(--color-text-secondary);
	}
</style>
