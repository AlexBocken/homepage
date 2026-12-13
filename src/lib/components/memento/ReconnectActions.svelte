<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { m, type MementoLang } from '#lib/js/mementoI18n.ts';
	import { api } from '#lib/memento/api.ts';

	/**
	 * What to do about a "time to reconnect": log that you were in touch
	 * (records a check-in event, which resets the clock), or snooze it.
	 */
	let {
		contactId,
		lang,
		snoozedUntil = null,
		compact = false
	}: { contactId: string; lang: MementoLang; snoozedUntil?: string | null; compact?: boolean } = $props();
	let menuOpen = $state(false);

	const t = $derived(m[lang]);
	const tt = $derived(t as Record<string, string>);
	let busy = $state(false);
	let errorMsg = $state('');
	const SNOOZE = [7, 30, 90] as const;

	async function act(body: object) {
		busy = true;
		errorMsg = '';
		try {
			await api(`/contacts/${contactId}/nudge`, 'POST', body);
			menuOpen = false;
			await refreshAll();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		} finally {
			busy = false;
		}
	}
</script>

<span class="actions">
	<button type="button" class="act primary" disabled={busy} onclick={() => act({ action: 'logged', title: t.checkin_title })}>✓ {t.logged_it}</button>
	{#if compact}
		<details class="later" bind:open={menuOpen}>
			<summary class="act">{t.later}</summary>
			<span class="menu" role="group" aria-label={t.snooze}>
				{#each SNOOZE as d (d)}
					<button type="button" disabled={busy} onclick={() => act({ action: 'snooze', days: d })}>{tt[`snooze_${d}`]}</button>
				{/each}
			</span>
		</details>
	{:else}
		<span class="snooze" role="group" aria-label={t.snooze}>
			<span class="label">{t.snooze}</span>
			{#each SNOOZE as d (d)}
				<button type="button" class="act" disabled={busy} onclick={() => act({ action: 'snooze', days: d })}>{tt[`snooze_${d}`]}</button>
			{/each}
		</span>
	{/if}
	{#if snoozedUntil}
		<button type="button" class="act" disabled={busy} onclick={() => act({ action: 'snooze', days: 0 })}>{t.unsnooze}</button>
	{/if}
	{#if errorMsg}<span class="m-error" role="alert">{errorMsg}</span>{/if}
</span>

<style>
	.actions {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.35rem 0.6rem;
		align-items: center;
	}
	.snooze {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
	}
	.label {
		font-size: 0.75rem;
		color: var(--color-text-tertiary);
		margin-right: 0.1rem;
	}
	.act {
		border: 1px solid var(--color-border);
		background: var(--color-bg-secondary);
		color: var(--color-text-primary);
		border-radius: var(--radius-pill);
		padding: 0.15rem 0.6rem;
		font: inherit;
		font-size: 0.78rem;
		cursor: pointer;
	}
	.act:hover {
		background: var(--color-bg-elevated);
	}
	.act.primary {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--color-text-on-primary);
	}
	.later {
		position: relative;
	}
	.later summary {
		list-style: none;
	}
	.later summary::-webkit-details-marker {
		display: none;
	}
	.menu {
		position: absolute;
		right: 0;
		top: calc(100% + 0.3rem);
		z-index: 5;
		display: flex;
		flex-direction: column;
		min-width: 8rem;
		padding: 0.25rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-md);
	}
	.menu button {
		border: none;
		background: none;
		text-align: left;
		padding: 0.4rem 0.6rem;
		border-radius: var(--radius-sm);
		color: var(--color-text-primary);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.menu button:hover {
		background: var(--color-bg-elevated);
	}
	.act:disabled {
		opacity: 0.6;
		cursor: default;
	}
</style>
