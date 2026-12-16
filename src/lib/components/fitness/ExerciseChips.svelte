<script>
	/**
	 * The chip row describing an exercise: type, body part, equipment, and
	 * optionally target muscle.
	 *
	 * Shared by the exercise list and the exercise detail page so both describe an
	 * exercise the same way. The list previously showed body part and equipment as
	 * plain text with a lone STRETCH pill wedged into the name, which made stretches
	 * look like the only exercise with attributes worth chipping.
	 *
	 * Type, body part and equipment are set on every exercise in the catalogue, so
	 * every row gets the same three chips. A missing type is still rendered as a
	 * gap rather than guessed at — see the classification note in data/exercises.ts.
	 */
	import BicepsFlexed from '@lucide/svelte/icons/biceps-flexed';
	import ActivityIcon from '#lib/components/fitness/ActivityIcon.svelte';
	import EquipmentIcon from '#lib/components/fitness/EquipmentIcon.svelte';
	import StretchIcon from '#lib/components/fitness/StretchIcon.svelte';
	import { exerciseTypeKey } from '#lib/data/exerciseType.ts';
	import { BODY_PART_MUSCLES, MUSCLE_GROUPS, muscleGroupsOf } from '#lib/data/muscleMap.ts';
	import { m } from '#lib/js/fitnessI18n.ts';

	/**
	 * `lang` is a prop rather than sniffed off the URL: both call sites already have
	 * it, and a chip row has no business knowing about routing.
	 * @type {{
	 *   exercise: { exerciseType?: string, bodyPart?: string, equipment?: string, target?: string, localBodyPart?: string, localEquipment?: string, localTarget?: string } | null | undefined,
	 *   lang: 'en' | 'de',
	 *   showTarget?: boolean,
	 *   size?: 'sm' | 'md',
	 *   icons?: boolean,
	 *   hrefFor?: (filter: import('#lib/fitness/exerciseCatalog.ts').CatalogQuery) => string,
	 * }}
	 */
	let { exercise, lang, showTarget = false, size = 'md', icons = false, hrefFor } = $props();

	const t = $derived(m[lang]);

	const typeKey = $derived(exerciseTypeKey(exercise?.exerciseType));

	/**
	 * Cardio exercises restate their category in the anatomy fields: 26 carry
	 * `bodyPart: 'cardio'` and 11 carry `target: 'cardiovascular system'`, neither of
	 * which is a body part or a muscle. Left alone they read "Cardio · cardio ·
	 * machine" and "Cardio · Body weight · cardiovascular system". Drop those chips
	 * when the type chip is present to carry the meaning; anything with a real muscle
	 * (assault-bike-run targets quadriceps) keeps it.
	 *
	 * Keyed off the raw fields, not the localised labels: in German the pill reads
	 * "Cardio" while the labels are "Ausdauer" and "Herz-Kreislauf-System", so
	 * comparing display strings would leave the duplicates standing in German.
	 */
	const showBodyPart = $derived(
		!!exercise?.localBodyPart && !(typeKey && exercise?.bodyPart === 'cardio')
	);
	const renderTarget = $derived(
		showTarget
			&& !!exercise?.localTarget
			&& !(typeKey === 'cardio' && exercise?.target === 'cardiovascular system')
	);
	// With `hrefFor`, each chip leads to the exercises that share it. Not in a list,
	// where the whole row is a link already.
	const typeHref = $derived(typeKey && hrefFor?.({ type: typeKey === 'cardio' || typeKey === 'stretch' ? typeKey : 'non-stretch' }));
	const equipmentHref = $derived(exercise?.equipment && hrefFor?.({ equipment: [exercise.equipment] }));
	/** @param {string[] | undefined} muscles */
	const musclesHref = (muscles) => {
		const known = (muscles ?? []).filter((x) => /** @type {readonly string[]} */ (MUSCLE_GROUPS).includes(x));
		return known.length ? hrefFor?.({ muscles: known }) : undefined;
	};
	const bodyPartHref = $derived(musclesHref(BODY_PART_MUSCLES[exercise?.bodyPart ?? '']));
	const targetHref = $derived(musclesHref(muscleGroupsOf(exercise?.target ?? '')));
	const typeLabel = $derived(
		typeKey === 'stretch' ? t.stretch_pill
			: typeKey === 'strength' ? t.strength_pill
			: typeKey === 'cardio' ? t.cardio_pill
			: typeKey === 'plyo' ? t.plyo_pill
			: ''
	);
</script>

<div class="tags" class:sm={size === 'sm'}>
	{#if typeKey}
		<svelte:element this={typeHref ? 'a' : 'span'} href={typeHref || undefined} class="tag type-{typeKey}">
			<!-- The ones on the list's tabs, which count jumps as strength too -->
			{#if icons}
				{#if typeKey === 'cardio'}
					<ActivityIcon activity="running" size={14} />
				{:else if typeKey === 'stretch'}
					<StretchIcon size={14} />
				{:else}
					<BicepsFlexed size={14} strokeWidth={2.2} />
				{/if}
			{/if}
			{typeLabel}
		</svelte:element>
	{/if}
	{#if showBodyPart}
		<svelte:element this={bodyPartHref ? 'a' : 'span'} href={bodyPartHref || undefined} class="tag body-part">{exercise?.localBodyPart}</svelte:element>
	{/if}
	{#if exercise?.localEquipment}
		<svelte:element this={equipmentHref ? 'a' : 'span'} href={equipmentHref || undefined} class="tag equipment">
			{#if icons && exercise.equipment}<EquipmentIcon equipment={exercise.equipment} />{/if}
			{exercise.localEquipment}
		</svelte:element>
	{/if}
	{#if renderTarget}
		<svelte:element this={targetHref ? 'a' : 'span'} href={targetHref || undefined} class="tag target">{exercise?.localTarget}</svelte:element>
	{/if}
</div>

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.25rem 0.6rem;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: capitalize;
		white-space: nowrap;
	}
	a.tag {
		text-decoration: none;
		transition: scale var(--transition-fast);
	}
	a.tag:hover,
	a.tag:focus-visible {
		scale: 1.05;
	}
	.body-part { background: rgba(94, 129, 172, 0.2); color: var(--lightblue); }
	.equipment { background: rgba(163, 190, 140, 0.2); color: var(--green); }
	.target { background: rgba(208, 135, 112, 0.2); color: var(--orange); }
	.tag.type-stretch,
	.tag.type-strength,
	.tag.type-cardio,
	.tag.type-plyo {
		font-weight: 700;
		letter-spacing: 0.04em;
	}
	.tag.type-stretch { background: rgba(180, 142, 173, 0.2); color: var(--purple); }
	.tag.type-strength { background: rgba(94, 129, 172, 0.2); color: var(--blue); }
	.tag.type-cardio { background: rgba(191, 97, 106, 0.2); color: var(--red); }
	.tag.type-plyo { background: rgba(235, 203, 139, 0.22); color: var(--color-amber-text); }

	/* Dense list rows: smaller chips, tighter gaps. */
	.tags.sm {
		gap: 0.3rem;
	}
	.tags.sm .tag {
		padding: 0.1rem 0.4rem;
		font-size: 0.62rem;
		font-weight: 600;
	}
	.tags.sm .tag.type-stretch,
	.tags.sm .tag.type-strength,
	.tags.sm .tag.type-cardio,
	.tags.sm .tag.type-plyo {
		font-weight: 700;
	}
</style>
