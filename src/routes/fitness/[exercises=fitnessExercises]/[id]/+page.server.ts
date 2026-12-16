import type { PageServerLoad } from './$types';
import { errorWithVerse } from '#lib/server/errorQuote.ts';
import { exerciseMotion } from '#lib/fitness/exerciseMotion.ts';
import motionHashes from 'virtual:exercise-motion';

export const load: PageServerLoad = async ({ params, fetch, url, request }) => {
	const lang = url.pathname.includes('/uebungen') ? 'de' : 'en';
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
		similar: exerciseData.similar ?? [],
		history: await historyRes.json(),
		stats: await statsRes.json()
	};
};
