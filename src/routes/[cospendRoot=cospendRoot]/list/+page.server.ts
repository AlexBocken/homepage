import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { existsSync } from 'node:fs';
import { resolveStaticAsset } from '#lib/server/staticAsset.ts';
import { getShoppingUser } from '#lib/server/shoppingAuth.ts';
import { dbConnect } from '#utils/db.ts';
import { ShoppingList, type IShoppingItem } from '#models/ShoppingList.ts';
import type { ShoppingItem } from '#lib/js/shoppingSync.svelte.ts';

function serializeItems(items: IShoppingItem[]): ShoppingItem[] {
  return items.map((it) => ({
    ...it,
    addedAt: it.addedAt instanceof Date ? it.addedAt.toISOString() : String(it.addedAt)
  }));
}

function loyaltyCards() {
  return {
    hasSupercard: existsSync(resolveStaticAsset('shopping/supercard.svg')),
    hasCumulus: existsSync(resolveStaticAsset('shopping/cumulus.svg'))
  };
}

export const load: PageServerLoad = async ({ locals, url }) => {
  const session = locals.session ?? await locals.auth();
  const token = url.searchParams.get('token');

  // Allow access with valid share token even without session
  if (!session && token) {
    const user = await getShoppingUser(locals, url);
    if (user) {
      await dbConnect();
      const list = await ShoppingList.findOne().lean();
      return {
        session: null,
        shareToken: token,
        initialList: list ? { version: list.version, items: serializeItems(list.items) } : { version: 0, items: [] as ShoppingItem[] },
        loyalty: loyaltyCards()
      };
    }
  }

  if (!session) throw redirect(302, '/login');

  await dbConnect();
  const list = await ShoppingList.findOne().lean();
  return {
    session,
    shareToken: null,
    initialList: list ? { version: list.version, items: serializeItems(list.items) } : { version: 0, items: [] as ShoppingItem[] },
    loyalty: loyaltyCards()
  };
};
