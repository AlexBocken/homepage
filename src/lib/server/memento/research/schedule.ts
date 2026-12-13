/**
 * Nightly client research: an hourly tick runs every user whose research is
 * on and whose chosen hour (Zurich time) has come. Users run one after the
 * other — one model on one GPU. Not in dev (no GPU there, and the dev server
 * shouldn't search the web on its own).
 */
import cron from 'node-cron';
import { dev } from '$app/env';
import { dbConnect } from '#utils/db.ts';
import { MementoSettings } from '#models/MementoSettings.ts';
import { MementoResearchRun } from '#models/MementoResearchRun.ts';
import { runResearch } from './run';
import { afterNightlyRun, afterReportsFound } from './notify';
import { findReportsInSeason } from './report';

const TZ = 'Europe/Zurich';
let task: ReturnType<typeof cron.schedule> | null = null;
let busy = false;

export const zurichHour = (d = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }).format(d));

export async function nightlyTick(hour = zurichHour()): Promise<void> {
	if (busy) return;
	busy = true;
	try {
		await dbConnect();
		const due = await MementoSettings.find({ 'research.enabled': true, 'research.hour': hour }, { createdBy: 1 }).lean();
		for (const s of due) {
			const user = String(s.createdBy);
			if (await MementoResearchRun.exists({ createdBy: user, status: 'running' })) continue;
			console.log(`[research] nightly run for ${user}`);
			const runId = await runResearch(user, { trigger: 'nightly' });
			await afterNightlyRun(user, runId).catch((e) => console.error('[research] notify failed', e));
			// Reporting season: look for new annual / half-year reports (suggested, read on confirm).
			const reports = await findReportsInSeason(user).catch((e) => (console.error('[reports] search failed', e), [] as string[]));
			await afterReportsFound(user, reports).catch((e) => console.error('[reports] notify failed', e));
		}
	} catch (e) {
		console.error('[research] nightly tick failed', e);
	} finally {
		busy = false;
	}
}

export function startResearchSchedule(): void {
	if (dev || task) return;
	task = cron.schedule('0 * * * *', () => void nightlyTick(), { timezone: TZ });
	console.log('[research] nightly schedule started (hourly tick)');
}
