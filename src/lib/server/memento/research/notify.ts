/**
 * After a nightly run: if there's news about people I know, one push
 * notification to my devices, opening Coming up.
 */
import { MementoNewsItem } from '#models/MementoNewsItem.ts';
import { MementoResearchRun } from '#models/MementoResearchRun.ts';
import { MementoReport } from '#models/MementoReport.ts';
import { MementoCompany } from '#models/MementoCompany.ts';
import { getSettings } from '#lib/server/memento/repo.ts';
import { sendToUser } from '#lib/server/memento/push.ts';
import { m } from '#lib/js/mementoI18n.ts';
import { slugParam } from '#lib/memento/slug.ts';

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

/** New report suggestions: one push, to the company page (or the first of several). */
export async function afterReportsFound(user: string, reportIds: string[]): Promise<void> {
	if (!reportIds.length) return;
	const reports = await MementoReport.find({ _id: { $in: reportIds }, createdBy: user }, { companyId: 1 }).lean();
	const companies = await MementoCompany.find({ _id: { $in: reports.map((r) => r.companyId) }, createdBy: user }, { name: 1 }).lean();
	if (!companies.length) return;
	const t = m[(await getSettings(user)).research.lang];
	const names = companies.map((c) => c.name).join(', ');
	await sendToUser(user, {
		title: t.push_reports_title,
		body: t.push_reports_body.replace('{names}', names),
		url: `/memento/companies/${slugParam(String(companies[0]._id), companies[0].name)}`,
		tag: 'memento-reports'
	});
}
