import type { NewsItemDTO } from './types';

/**
 * Coming up → "Worth mentioning": new items that touch people I know (they're
 * mentioned, or there's a talking point for them), people mentioned by name
 * first, then the most relevant, then the newest.
 */
export function worthMentioning(news: NewsItemDTO[], limit = 6): NewsItemDTO[] {
	return news
		.filter((n) => n.status === 'new' && (n.mentionedContactIds.length || n.talkingPoints.length))
		.sort(
			(a, b) =>
				Number(b.mentionedContactIds.length > 0) - Number(a.mentionedContactIds.length > 0) ||
				b.relevance - a.relevance ||
				(b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
		)
		.slice(0, limit);
}

/** Contacts with news: mentioned, or a talking point for them (for `has:news`). */
export function contactsWithNews(news: NewsItemDTO[]): Set<string> {
	const s = new Set<string>();
	for (const n of news) {
		for (const id of n.mentionedContactIds) s.add(id);
		for (const p of n.talkingPoints) s.add(p.contactId);
	}
	return s;
}
