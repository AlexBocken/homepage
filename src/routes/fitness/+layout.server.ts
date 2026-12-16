import type { LayoutServerLoad } from './$types';
import { exerciseIconFile } from '#lib/fitness/exerciseMotion.ts';
import motionHashes from 'virtual:exercise-motion';
import { clientSession } from '#lib/server/session.ts';

export const load: LayoutServerLoad = async ({ locals }) => {
	return {
		session: clientSession(locals.session ?? await locals.auth()),
		// For pages that only know an exercise's id, like a running workout (ExerciseIcon.svelte)
		exerciseIcons: exerciseIconFile(motionHashes)
	};
};
