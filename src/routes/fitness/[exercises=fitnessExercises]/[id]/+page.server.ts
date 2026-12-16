import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { errorWithVerse } from '#lib/server/errorQuote.ts';
import { canonicalExerciseId } from '#lib/data/exerciseAliases.ts';
import { exerciseMotion } from '#lib/fitness/exerciseMotion.ts';
import motionHashes from 'virtual:exercise-motion';
import icons from 'virtual:exercise-icons';

export const load: PageServerLoad = async ({ params, fetch, url, request }) => {
	const lang = url.pathname.includes('/uebungen') ? 'de' : 'en';
	// Merged with another exercise since: old links and workouts still lead here.
	const id = canonicalExerciseId(params.id);
	if (id !== params.id) redirect(308, `/fitness/${params.exercises}/${id}`);

	const [exerciseRes, historyRes, statsRes] = await Promise.all([
		fetch(`/api/fitness/exercises/${params.id}?lang=${lang}`),
		fetch(`/api/fitness/exercises/${params.id}/history?limit=20`),
		fetch(`/api/fitness/exercises/${params.id}/stats`)
	]);

	if (!exerciseRes.ok) {
		await errorWithVerse(fetch, url.pathname, 404, 'Exercise not found');
	}

	const exerciseData = await exerciseRes.json();

	return {
		exercise: exerciseData.exercise,
		motion: exerciseMotion(params.id, request.headers.get('user-agent'), motionHashes),
		icon: icons[params.id],
		similar: exerciseData.similar ?? [],
		history: await historyRes.json(),
		stats: await statsRes.json()
	};
};
