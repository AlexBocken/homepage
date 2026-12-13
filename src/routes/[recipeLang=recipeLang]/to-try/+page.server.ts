import type { PageServerLoad } from "./$types";
import { redirect } from '@sveltejs/kit';
import { ToTryRecipe } from '#models/ToTryRecipe.ts';
import { dbConnect } from '#utils/db.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
    const session = locals.session ?? await locals.auth();

    if (!session?.user) {
        const callbackUrl = encodeURIComponent(`/${params.recipeLang}/to-try`);
        throw redirect(302, `/login?callbackUrl=${callbackUrl}`);
    }

    if (!session.user.groups?.includes('rezepte_users')) {
        throw redirect(302, `/${params.recipeLang}`);
    }

    await dbConnect();

    try {
        const items = await ToTryRecipe.find().sort({ createdAt: -1 }).lean();
        return {
            items: JSON.parse(JSON.stringify(items)),
            session
        };
    } catch (e) {
        return {
            items: [],
            error: 'Failed to load to-try recipes'
        };
    }
};
