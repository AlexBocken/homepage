<script>
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getExerciseById } from '#lib/data/exerciseLookup.ts';
	import { detectFitnessLang, fitnessSlugs } from '#lib/js/fitnessI18n.ts';

	let { exerciseId, plain = false } = $props();

	const lang = $derived(detectFitnessLang(page.url.pathname));
	const sl = $derived(fitnessSlugs(lang));

	const name = $derived(getExerciseById(exerciseId, lang)?.localName);
</script>

{#if name}
	{#if plain}
		<span class="exercise-plain">{name}</span>
	{:else}
		<a href={resolve('/fitness/[exercises=fitnessExercises]/[id]', { exercises: sl.exercises, id: exerciseId })} class="exercise-link">{name}</a>
	{/if}
{:else}
	<span class="exercise-unknown">Unknown Exercise</span>
{/if}

<style>
	.exercise-link {
		color: var(--color-primary);
		text-decoration: none;
		font-weight: 600;
	}
	.exercise-link:hover {
		text-decoration: underline;
	}
	.exercise-plain {
		color: inherit;
		font: inherit;
	}
	.exercise-unknown {
		color: var(--red);
		font-style: italic;
	}
</style>
