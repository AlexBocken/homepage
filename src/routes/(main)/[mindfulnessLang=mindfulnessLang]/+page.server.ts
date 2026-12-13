import { error } from '@sveltejs/kit';
import { MINDFULNESS_USERS } from '#lib/config/users.ts';
import { listTracks } from '#lib/server/mindfulness.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	// The hook gates this route; checked again so the page never relies on it alone.
	const session = locals.session ?? (await locals.auth());
	const nickname = session?.user?.nickname?.toLowerCase();
	if (!nickname || !MINDFULNESS_USERS.includes(nickname)) error(403, 'Forbidden');

	const tracks = await listTracks();
	return {
		lang: params.mindfulnessLang === 'mindfulness' ? ('en' as const) : ('de' as const),
		tracks: tracks.map(({ id, title, speaker }) => ({ id, title, speaker }))
	};
};
