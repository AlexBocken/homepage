/** Birthdays and other yearly dates coming up, for the Upcoming panel. */
import type { ContactDTO, DateKind } from './types';

export interface UpcomingDate {
	contact: ContactDTO;
	kind: DateKind;
	label: string;
	/** 0 = today. */
	inDays: number;
	/** Age / years since, when the year is known. */
	years: number | null;
}

const DAY = 86_400_000;

/** Yearly dates of active (not archived, not placeholder) contacts in the next `horizon` days. */
export function upcomingDates(contacts: ContactDTO[], now = new Date(), horizon = 30): UpcomingDate[] {
	const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	const out: UpcomingDate[] = [];
	for (const c of contacts) {
		if (c.archived || c.stub) continue;
		for (const d of c.dates) {
			let year = now.getUTCFullYear();
			let at = Date.UTC(year, d.month - 1, d.day);
			// Feb 29 in a common year lands on Mar 1 via Date.UTC — fine for a reminder.
			if (at < today) at = Date.UTC(++year, d.month - 1, d.day);
			const inDays = Math.round((at - today) / DAY);
			if (inDays > horizon) continue;
			out.push({ contact: c, kind: d.kind, label: d.label, inDays, years: d.year ? year - d.year : null });
		}
	}
	return out.sort((a, b) => a.inDays - b.inDays);
}
