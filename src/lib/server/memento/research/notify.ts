/**
 * After a nightly run: if there's news about people I know, one push
 * notification to my devices, opening Coming up.
 */
import { MementoNewsItem } from '$models/MementoNewsItem';
import { MementoResearchRun } from '$models/MementoResearchRun';
import { getSettings } from '$lib/server/memento/repo';
import { sendToUser } from '$lib/server/memento/push';
import { m } from '$lib/js/mementoI18n';

/** New items from this run that touch people I know. */
export async function newsWorthTelling(user: string, runId: string): Promise<number> {
	const run = await MementoResearchRun.findOne({ _id: runId, createdBy: user }, { startedAt: 1 }).lean();
	if (!run) return 0;
	return MementoNewsItem.countDocuments({
		createdBy: user,
		status: 'new',
		createdAt: { $gte: run.startedAt },
		$or: [{ 'mentionedContactIds.0': { $exists: true } }, { 'talkingPoints.0': { $exists: true } }]
	});
}

export async function afterNightlyRun(user: string, runId: string): Promise<void> {
	const n = await newsWorthTelling(user, runId);
	if (!n) return;
	const t = m[(await getSettings(user)).research.lang];
	const sent = await sendToUser(user, {
		title: t.push_news_title,
		body: (n === 1 ? t.push_news_one : t.push_news_many).replace('{n}', String(n)),
		url: '/memento/upcoming',
		tag: 'memento-news'
	});
	console.log(`[research] ${user}: ${n} items about people they know, pushed to ${sent} devices`);
}
