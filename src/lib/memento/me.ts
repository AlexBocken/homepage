/** My own face, from the site account (Authentik avatar), for "me" on project teams. */
type SessionUser = { name?: string | null; image?: string | null; nickname?: string } | null | undefined;

export function myAvatarUrl(user: SessionUser, full = false): string | null {
	if (!user) return null;
	const size = full ? 'full' : 'thumb';
	const img = user.image;
	if (typeof img === 'string' && img.includes('/static/user/full/')) return img.replace('/static/user/full/', `/static/user/${size}/`);
	if (img) return img;
	return user.nickname ? `https://bocken.org/static/user/${size}/${user.nickname}.webp` : null;
}
