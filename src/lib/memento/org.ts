/**
 * Org charts from reporting lines. A line lives on a job (`Employment.reportsTo`,
 * `dottedTo`, `level`), so it's per company and keeps its history when people
 * move. Only current jobs count. Peers are never stored: they're the people
 * with the same manager at the same company. Every walk is cycle-safe (the
 * server refuses cycles, but data can be edited from two sides).
 */
import { LEVELS, contactName, type ContactDTO, type Employment } from './types';

const LEVEL_RANK: Record<string, number> = Object.fromEntries(LEVELS.map((l, i) => [l, i]));

/** Current jobs of a contact (optionally at one company). */
export function currentJobsAt(c: ContactDTO, companyId?: string): Employment[] {
	return c.employment.filter((e) => !e.ended && (!companyId || e.companyId === companyId));
}

/** Senior first, then by name — the order of siblings in a chart. */
export function byRank(a: { contact: ContactDTO; job: Employment }, b: { contact: ContactDTO; job: Employment }): number {
	const ra = LEVEL_RANK[a.job.level] ?? LEVELS.length;
	const rb = LEVEL_RANK[b.job.level] ?? LEVELS.length;
	return ra - rb || contactName(a.contact).localeCompare(contactName(b.contact));
}

export interface OrgNode {
	contact: ContactDTO;
	job: Employment;
	children: OrgNode[];
	/** Their manager works elsewhere (holding, matrix): shown on the card. */
	managerElsewhere: ContactDTO | null;
	/** Dotted lines, resolved. */
	dotted: ContactDTO[];
	/** People below, at any depth. */
	size: number;
}

export interface CompanyOrg {
	/** Top of each known tree (people with reports, or whose manager is elsewhere). */
	roots: OrgNode[];
	/** People at the company with no known line either way. */
	unplaced: OrgNode[];
	/** Everyone at the company, by id. */
	nodes: Map<string, OrgNode>;
}

/** The org chart of one company, from the current jobs there. */
export function companyOrg(contacts: ContactDTO[], companyId: string): CompanyOrg {
	const byId = new Map(contacts.map((c) => [c._id, c]));
	const nodes = new Map<string, OrgNode>();
	for (const c of contacts) {
		if (c.archived) continue;
		const job = currentJobsAt(c, companyId)[0];
		if (!job) continue;
		nodes.set(c._id, {
			contact: c,
			job,
			children: [],
			managerElsewhere: null,
			dotted: (job.dottedTo ?? []).map((id) => byId.get(id)).filter((x): x is ContactDTO => !!x),
			size: 0
		});
	}
	const hasParent = new Set<string>();
	for (const n of nodes.values()) {
		const m = n.job.reportsTo;
		if (!m) continue;
		const parent = nodes.get(m);
		if (parent && parent !== n && !reaches(nodes, parent, n.contact._id)) {
			parent.children.push(n);
			hasParent.add(n.contact._id);
		} else if (!parent) {
			n.managerElsewhere = byId.get(m) ?? null;
		}
	}
	const sizeOf = (n: OrgNode, seen: Set<string>): number => {
		if (seen.has(n.contact._id)) return 0;
		seen.add(n.contact._id);
		n.children.sort(byRank);
		n.size = n.children.reduce((s, ch) => s + 1 + sizeOf(ch, seen), 0);
		return n.size;
	};
	const tops = [...nodes.values()].filter((n) => !hasParent.has(n.contact._id));
	for (const n of tops) sizeOf(n, new Set());
	const roots = tops.filter((n) => n.children.length || n.managerElsewhere || n.job.reportsTo).sort((a, b) => b.size - a.size || byRank(a, b));
	const unplaced = tops.filter((n) => !roots.includes(n)).sort(byRank);
	return { roots, unplaced, nodes };
}

/** Whether `targetId` is at or below `from` (guards against adding a cycle). */
function reaches(nodes: Map<string, OrgNode>, from: OrgNode, targetId: string): boolean {
	// Walk up from `from`: if we meet target, linking target above would loop.
	const seen = new Set<string>();
	let cur: OrgNode | undefined = from;
	while (cur && !seen.has(cur.contact._id)) {
		if (cur.contact._id === targetId) return true;
		seen.add(cur.contact._id);
		cur = cur.job.reportsTo ? nodes.get(cur.job.reportsTo) : undefined;
	}
	return false;
}

/** One current job seen from the person: manager, chain above, peers, reports, dotted lines. */
export interface OrgView {
	job: Employment;
	manager: ContactDTO | null;
	/** Manager first, then their manager … (cycle-safe). */
	chain: ContactDTO[];
	peers: ContactDTO[];
	reports: ContactDTO[];
	dotted: ContactDTO[];
	/** People with a dotted line to this person. */
	dottedFrom: ContactDTO[];
}

/** The reporting picture around one contact, per current job (jobs with nothing to show are left out). */
export function orgAround(contacts: ContactDTO[], id: string): OrgView[] {
	const byId = new Map(contacts.map((c) => [c._id, c]));
	const me = byId.get(id);
	if (!me) return [];
	const live = contacts.filter((c) => !c.archived);
	const views: OrgView[] = [];
	// One view per company: several current jobs at the same one ("Partner" and
	// "Board member") would otherwise give the same view twice — and the page keys
	// its views by company. The job that carries the reporting line wins.
	const perCompany = new Map<string, Employment>();
	for (const j of currentJobsAt(me)) {
		const had = perCompany.get(j.companyId);
		if (!had || (!had.reportsTo && j.reportsTo) || (!had.reportsTo && !had.level && j.level)) perCompany.set(j.companyId, j);
	}
	for (const job of perCompany.values()) {
		const at = job.companyId;
		const manager = job.reportsTo ? (byId.get(job.reportsTo) ?? null) : null;
		const chain = chainAbove(byId, me, at);
		const sameCo = live.filter((c) => c._id !== id && currentJobsAt(c, at).length);
		const peers = job.reportsTo ? sameCo.filter((c) => currentJobsAt(c, at).some((j) => j.reportsTo === job.reportsTo)) : [];
		const reports = live.filter((c) => c._id !== id && currentJobsAt(c).some((j) => j.reportsTo === id && j.companyId === at));
		const dotted = (job.dottedTo ?? []).map((d) => byId.get(d)).filter((x): x is ContactDTO => !!x);
		const dottedFrom = live.filter((c) => c._id !== id && currentJobsAt(c, at).some((j) => (j.dottedTo ?? []).includes(id)));
		const rank = (list: ContactDTO[]) =>
			list
				.map((c) => ({ contact: c, job: currentJobsAt(c, at)[0] ?? currentJobsAt(c)[0] }))
				.sort(byRank)
				.map((x) => x.contact);
		if (manager || peers.length || reports.length || dotted.length || dottedFrom.length || job.level) {
			views.push({ job, manager, chain, peers: rank(peers), reports: rank(reports), dotted, dottedFrom: rank(dottedFrom) });
		}
	}
	return views;
}

/**
 * The managers above `c`: their manager in the job at `companyId` (or any
 * current job), then that manager's, and so on.
 */
export function chainAbove(byId: Map<string, ContactDTO>, c: ContactDTO, companyId?: string): ContactDTO[] {
	const out: ContactDTO[] = [];
	const seen = new Set([c._id]);
	let cur: ContactDTO | undefined = c;
	let at = companyId;
	while (cur) {
		const job: Employment | undefined = (at ? currentJobsAt(cur, at) : []).find((j) => j.reportsTo) ?? currentJobsAt(cur).find((j) => j.reportsTo);
		const next: ContactDTO | undefined = job?.reportsTo ? byId.get(job.reportsTo) : undefined;
		if (!next || seen.has(next._id)) break;
		seen.add(next._id);
		out.push(next);
		at = job!.companyId;
		cur = next;
	}
	return out;
}

/** Per contact: names of managers, everyone above, peers and dotted lines — what the search needs. */
export function orgNames(contacts: ContactDTO[]): Map<string, { managers: string[]; above: string[]; peers: string[]; dotted: string[] }> {
	const byId = new Map(contacts.map((c) => [c._id, c]));
	const out = new Map<string, { managers: string[]; above: string[]; peers: string[]; dotted: string[] }>();
	// Who reports to whom where: (company, manager) → people.
	const under = new Map<string, string[]>();
	for (const c of contacts) {
		for (const j of currentJobsAt(c)) {
			if (!j.reportsTo) continue;
			const k = `${j.companyId}:${j.reportsTo}`;
			under.set(k, [...(under.get(k) ?? []), c._id]);
		}
	}
	const name = (id: string) => (byId.get(id) ? contactName(byId.get(id)!) : '');
	for (const c of contacts) {
		const jobs = currentJobsAt(c);
		const managers = jobs.map((j) => (j.reportsTo ? name(j.reportsTo) : '')).filter(Boolean);
		const above = chainAbove(byId, c).map(contactName);
		const peers = new Set<string>();
		for (const j of jobs) {
			if (!j.reportsTo) continue;
			for (const id of under.get(`${j.companyId}:${j.reportsTo}`) ?? []) if (id !== c._id) peers.add(name(id));
		}
		const dotted = jobs.flatMap((j) => (j.dottedTo ?? []).map(name)).filter(Boolean);
		out.set(c._id, { managers, above, peers: [...peers], dotted });
	}
	return out;
}
