/**
 * Server side of the exercise catalogue: searches the list, projects the
 * results to `ExerciseSummary`, and adds the long texts for an exercise's page.
 * Used by the catalogue endpoints and by the exercises page's server load,
 * which needs the first result set for a script-free render.
 */
import { exercises, type Exercise, type ExerciseId } from '#lib/data/exercises.ts';
import { exerciseEntry, localizeExercise, type LocalizedExercise } from '#lib/data/exerciseLookup.ts';
import { exerciseTexts } from '#lib/data/exerciseTexts.ts';
import { isStretchType } from '#lib/data/exerciseType.ts';
import { musclesWorked } from '#lib/data/muscleMap.ts';
import { exerciseThumbnail } from '#lib/fitness/exerciseMotion.ts';
import { fuzzyScore } from '#lib/js/fuzzy.ts';
import motionFiles from 'virtual:exercise-motion';
import icons from 'virtual:exercise-icons';
import type { CatalogFilters, CatalogQuery, ExerciseSummary } from '#lib/fitness/exerciseCatalog.ts';

/** What can be found and picked. A retired exercise only answers to its id. */
const listed: readonly Exercise[] = exercises.filter((e: Exercise) => !e.retired);

export function toSummary(e: LocalizedExercise): ExerciseSummary {
	const thumbnail = exerciseThumbnail(e.id, icons, motionFiles);
	return {
		id: e.id,
		name: e.name,
		localName: e.localName,
		exerciseType: e.exerciseType,
		bodyPart: e.bodyPart,
		equipment: e.equipment,
		target: e.target,
		localBodyPart: e.localBodyPart,
		localEquipment: e.localEquipment,
		localTarget: e.localTarget,
		...(thumbnail ? { thumbnail } : {})
	};
}

/** The first `count` with their icons written out, about half a kilobyte each: they show at once, the others when the file with all icons is there. */
export function withIcons(list: ExerciseSummary[], count = list.length): ExerciseSummary[] {
	return list.map((e, i) => (i < count && e.thumbnail ? { ...e, icon: icons[e.id] } : e));
}

export function searchCatalog(query: CatalogQuery, lang: 'en' | 'de'): ExerciseSummary[] {
	const type = query.type ?? 'all';
	// Cardio is its own category. An explicit bodyPart list wins over the tab.
	const bodyParts = query.bodyParts?.length ? query.bodyParts : type === 'cardio' ? ['cardio'] : null;

	const found = listed.filter((e) => {
		if (bodyParts && !bodyParts.includes(e.bodyPart)) return false;
		if (query.equipment?.length && !query.equipment.includes(e.equipment)) return false;
		if (query.target && e.target !== query.target) return false;
		if (type === 'stretch' && !isStretchType(e.type)) return false;
		// Keep the categories mutually exclusive: "Strength" means non-stretch *and* non-cardio.
		if (type === 'non-stretch' && (isStretchType(e.type) || e.bodyPart === 'cardio')) return false;
		if (query.muscles?.length) {
			const { primary, secondary } = musclesWorked(e);
			if (!query.muscles.some((g) => primary.has(g) || secondary.has(g))) return false;
		}
		return true;
	});

	let results = found.map((e) => localizeExercise(e, lang));
	const q = query.q?.trim().toLowerCase();
	if (q) {
		results = results
			.map((exercise) => {
				const { localName, name, localTarget, localBodyPart, localEquipment, localSecondaryMuscles } = exercise;
				const text = [localName, name, localTarget, localBodyPart, localEquipment, ...localSecondaryMuscles].join(' ');
				return { exercise, score: fuzzyScore(q, text.toLowerCase()) };
			})
			.filter(({ score }) => score > 0)
			.sort((a, b) => b.score - a.score)
			.map(({ exercise }) => exercise);
	}
	return results.map(toSummary);
}

export function catalogFilters(): CatalogFilters {
	const values = (pick: (e: Exercise) => string) => [...new Set(listed.map(pick))].sort();
	return {
		bodyParts: values((e) => e.bodyPart),
		equipment: values((e) => e.equipment),
		targets: values((e) => e.target)
	};
}

export interface ExerciseDetails extends LocalizedExercise {
	overview: string;
	localInstructions: readonly string[];
}

/** An exercise with its texts, for its own page. */
export function exerciseDetails(id: string, lang: 'en' | 'de'): ExerciseDetails | undefined {
	const e = exerciseEntry(id);
	if (!e) return undefined;
	const text = exerciseTexts[e.id as ExerciseId];
	return { ...localizeExercise(e, lang), overview: text.overview[lang], localInstructions: text.instructions[lang] };
}

/** The ones an exercise names itself, then those with the same muscle, body part and equipment. */
export function similarExercises(id: string, lang: 'en' | 'de', limit = 4): ExerciseSummary[] {
	const source = exerciseEntry(id);
	if (!source) return [];
	const named = (source.similar ?? []).map(exerciseEntry).filter((e) => e !== undefined);
	const others = listed
		.filter((e) => e.id !== source.id && !named.includes(e))
		.map((e) => ({
			e,
			score: (e.target === source.target ? 3 : 0) + (e.bodyPart === source.bodyPart ? 2 : 0) + (e.equipment === source.equipment ? 1 : 0)
		}))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.map(({ e }) => e);
	return [...named, ...others].slice(0, limit).map((e) => toSummary(localizeExercise(e, lang)));
}
