<script>
	import { getExerciseById } from '#lib/data/exerciseLookup.ts';
	import EllipsisVertical from '@lucide/svelte/icons/ellipsis-vertical';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import { page } from '$app/state';
	import { detectFitnessLang, m } from '#lib/js/fitnessI18n.ts';

	const lang = $derived(detectFitnessLang(page.url.pathname));
	const t = $derived(m[lang]);

	/**
	 * @type {{
	 *   template: { _id: string, name: string, mode?: string, activityType?: string, exercises: Array<{ exerciseId: string, sets: any[] }> },
	 *   lastUsed?: string | null,
	 *   onStart?: (() => void) | null,
	 *   onMenu?: ((e: MouseEvent) => void) | null,
	 *   href?: string | null,
	 *   body?: import('svelte').Snippet | null
	 * }}
	 *
	 * `href` turns the card into a real link instead of a click-handled div, for the
	 * boards that navigate rather than open a sheet (per-workout progress on the
	 * segments page) — so middle-click and open-in-new-tab work there.
	 *
	 * `body` replaces the middle of the card (the exercise preview / GPS badge) when the
	 * caller has something else to show in that slot, e.g. that workout's pace and
	 * attempt count. The chrome — surface, radius, hover lift, title, last-performed
	 * line — stays here, so every template card in the app looks the same wherever it
	 * appears.
	 */
	let { template, lastUsed = null, onStart = null, onMenu = null, href = null, body = null } = $props();

	/** @param {string} dateStr */
	function formatDate(dateStr) {
		const d = new Date(dateStr);
		const now = new Date();
		const diffMs = now.getTime() - d.getTime();
		const diffDays = Math.floor(diffMs / 86400000);
		if (diffDays === 0) return t.today;
		if (diffDays === 1) return t.yesterday;
		if (diffDays < 7) return t.days_ago_template.replace('{n}', String(diffDays));
		return d.toLocaleDateString(lang, { month: 'short', day: 'numeric' });
	}
</script>

{#snippet cardBody()}
	<div class="card-header">
		<h3 class="card-title">{template.name}</h3>
		{#if onMenu}
			<button
				class="menu-btn"
				onclick={(e) => { e.stopPropagation(); onMenu?.(e); }}
				aria-label="Template options"
			>
				<EllipsisVertical size={16} />
			</button>
		{/if}
	</div>
	{#if body}
		{@render body()}
	{:else if template.mode === 'gps'}
		<div class="gps-badge"><MapPin size={12} /> {template.activityType?.[0]?.toUpperCase()}{template.activityType?.slice(1) ?? 'Running'}</div>
	{:else}
		<ul class="exercise-preview">
			{#each template.exercises.slice(0, 4) as ex}
				{@const exercise = getExerciseById(ex.exerciseId, lang)}
				<li>{ex.sets.length} &times; {exercise?.localName ?? ex.exerciseId}</li>
			{/each}
			{#if template.exercises.length > 4}
				<li class="more">+{template.exercises.length - 4} {t.more}</li>
			{/if}
		</ul>
	{/if}
	{#if lastUsed}
		<p class="last-used">{t.last_performed} {formatDate(lastUsed)}</p>
	{/if}
{/snippet}

{#if href}
	<a class="template-card" {href}>{@render cardBody()}</a>
{:else}
	<div class="template-card" role="button" tabindex="0" onclick={() => onStart?.()} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStart?.(); }}}>
		{@render cardBody()}
	</div>
{/if}

<style>
	.template-card {
		display: flex;
		flex-direction: column;
		text-align: left;
		background: var(--color-surface);
		border: none;
		border-radius: 8px;
		box-shadow: var(--shadow-sm);
		padding: 1rem;
		cursor: pointer;
		transition: transform 150ms ease, box-shadow 150ms ease;
		width: 100%;
		font: inherit;
		color: inherit;
		text-decoration: none; /* the card renders as an <a> when given an href */
	}
	.template-card:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-md);
	}
	.template-card:active {
		transform: translateY(0);
	}
	.card-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 0.5rem;
	}
	.card-title {
		font-size: 0.95rem;
		font-weight: 700;
		margin: 0;
	}
	.menu-btn {
		background: none;
		border: none;
		color: var(--color-text-secondary);
		cursor: pointer;
		padding: 0.15rem;
		border-radius: 4px;
	}
	.menu-btn:hover {
		color: var(--color-primary);
	}
	.exercise-preview {
		list-style: none;
		padding: 0;
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}
	.exercise-preview li {
		padding: 0.1rem 0;
	}
	.exercise-preview .more {
		color: var(--color-primary);
		font-style: italic;
	}
	.gps-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.8rem;
		color: var(--blue);
		font-weight: 600;
	}
	.last-used {
		margin: 0.5rem 0 0;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
</style>
