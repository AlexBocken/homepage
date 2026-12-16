<script>
	import { page } from '$app/state';
	import { canonicalExerciseId } from '#lib/data/exerciseAliases.ts';
	import ExerciseThumbnail from '#lib/components/fitness/ExerciseThumbnail.svelte';

	/**
	 * The icon of an exercise on a page that knows no more than its id. The fitness
	 * layout says which file has it, so it works offline and for a workout that was
	 * never on the server.
	 * @type {{ exerciseId: string }}
	 */
	let { exerciseId } = $props();
</script>

{#if page.data.exerciseIcons}
	<ExerciseThumbnail src="{page.data.exerciseIcons}#{canonicalExerciseId(exerciseId)}" />
{/if}
