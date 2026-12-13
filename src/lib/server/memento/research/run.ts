/**
 * Client research: for each watched company, search recent news, read the
 * articles, let the local model classify and summarise them, match the people
 * I know, write talking points, and keep the relevant items. Per user; every
 * query is scoped by `createdBy` (this module and repo.ts are the only ones
 * touching the Memento models).
 *
 * The "agent" is deliberately a bounded pipeline: an 8–9B model on an 8 GB GPU
 * is reliable at one structured task per call, not at long tool loops.
 */
import { RESEARCH_DRY_RUN, RESEARCH_MODEL, SEARXNG_URL } from '$app/env/private';
import { dbConnect } from '#utils/db.ts';
import { MementoNewsItem } from '#models/MementoNewsItem.ts';
import { MementoResearchRun } from '#models/MementoResearchRun.ts';
import { getIndex } from '#lib/server/memento/repo.ts';
import { currentJobsAt } from '#lib/memento/org.ts';
import { compareFuzzyDesc } from '#lib/memento/fuzzyDate.ts';
import { contactName, type CompanyDTO, type ContactDTO, type MementoIndex } from '#lib/memento/types.ts';
import { dedupe, searchNews, type Found } from './sources';
import { fetchArticleText } from './extract';
import { classifyArticle, dryRunLlm, ollamaLlm, talkingPoint, type Llm } from './llm';
import { matchPeople, type PersonRef } from './match';

export const DEFAULT_MODEL = 'qwen3.5:9b';
/** Articles the model reads per run, across all companies (keeps a night to minutes). */
const BUDGET = 40;
const MIN_RELEVANCE = 0.35;
const KEEP_DAYS = 90;

export interface ResearchDeps {
	llm: Llm;
	fetchImpl?: typeof fetch;
	searxngUrl?: string;
	/** Synthetic sources too: exercise everything without network or GPU. */
	dryRun?: boolean;
}

/** From the build env (.env, .env_prod): SEARXNG_URL, RESEARCH_MODEL, RESEARCH_DRY_RUN=1. */
export function defaultDeps(): ResearchDeps {
	const dryRun = RESEARCH_DRY_RUN === '1';
	return {
		llm: dryRun ? dryRunLlm : ollamaLlm(RESEARCH_MODEL || DEFAULT_MODEL),
		searxngUrl: SEARXNG_URL || undefined,
		dryRun
	};
}

/** Companies to research: newsWatch 'on', or 'auto' while the client of an active or proposed project. */
export function watchedCompanies(idx: Pick<MementoIndex, 'companies' | 'projects'>): CompanyDTO[] {
	const activeClients = new Set(
		(idx.projects ?? []).filter((p) => p.clientId && (p.status === 'active' || p.status === 'proposal')).map((p) => p.clientId!)
	);
	return idx.companies.filter((c) => c.newsWatch === 'on' || ((c.newsWatch ?? 'auto') === 'auto' && activeClients.has(c._id)));
}

/** The people at a company, the ones I'm closest to / talked to last first. */
function peopleAt(contacts: ContactDTO[], companyId: string): ContactDTO[] {
	return contacts
		.filter((c) => !c.archived && currentJobsAt(c, companyId).length)
		.sort((a, b) => (b.closeness ?? 0) - (a.closeness ?? 0) || (b.lastContactAt ?? '').localeCompare(a.lastContactAt ?? ''));
}

/** Search queries for one company: its name (and an alias), and the people I know best there. */
export function queriesFor(company: CompanyDTO, people: ContactDTO[]): string[] {
	const q = [`"${company.name}"`, ...company.aliases.slice(0, 1).map((a) => `"${a}"`)];
	for (const p of people.filter((x) => !x.stub && (x.closeness ?? 0) >= 3).slice(0, 5)) q.push(`"${contactName(p)}" "${company.name}"`);
	return q;
}

function dryRunFound(company: CompanyDTO): Found[] {
	const d = new Date().toISOString().slice(0, 10);
	return [
		{ url: `https://example.com/dry-run/${company._id}/${d}/leadership`, title: `${company.name} appoints a new CIO`, source: 'example.com', publishedAt: d, snippet: `${company.name} has named a new Chief Information Officer.` },
		{ url: `https://example.com/dry-run/${company._id}/${d}/programme`, title: `${company.name} launches identity programme`, source: 'example.com', publishedAt: d, snippet: `A multi-year programme to modernise access management at ${company.name}.` }
	];
}

const lastEventWith = (idx: MementoIndex, contactId: string) =>
	idx.events.filter((e) => e.contactIds.includes(contactId)).sort((a, b) => compareFuzzyDesc(a.date, b.date))[0]?.title ?? '';

/** Research one user's companies (all watched, or the given ones). Returns the run's id. */
export async function runResearch(user: string, o: { companyIds?: string[]; trigger: 'manual' | 'nightly'; deps?: ResearchDeps; runId?: string }): Promise<string> {
	await dbConnect();
	const deps = o.deps ?? defaultDeps();
	const idx = await getIndex(user);
	const lang = idx.settings?.research?.lang === 'en' ? 'en' : 'de';
	const companies = o.companyIds ? idx.companies.filter((c) => o.companyIds!.includes(c._id)) : watchedCompanies(idx);
	const run =
		(o.runId ? await MementoResearchRun.findOne({ _id: o.runId, createdBy: user }) : null) ??
		(await MementoResearchRun.create({ createdBy: user, trigger: o.trigger, companyIds: companies.map((c) => c._id) }));
	const problems: string[] = [];
	let found = 0;
	let read = 0;
	let kept = 0;
	try {
		const refs: PersonRef[] = idx.contacts.map((c) => ({ id: c._id, given: c.name.given, family: c.name.family, aliases: c.aliases }));
		const perCompany = Math.max(3, Math.min(15, Math.ceil(BUDGET / Math.max(1, companies.length))));
		for (const company of companies) {
			if (read >= BUDGET) break;
			const people = peopleAt(idx.contacts, company._id);
			let gathered: Found[] = [];
			if (deps.dryRun) gathered = dryRunFound(company);
			else {
				for (const q of queriesFor(company, people)) {
					const r = await searchNews(q, { lang, searxngUrl: deps.searxngUrl, fetchImpl: deps.fetchImpl });
					gathered.push(...r.found);
					problems.push(...r.problems);
				}
			}
			found += gathered.length;
			const known = await MementoNewsItem.find({ createdBy: user, companyId: company._id }, { url: 1, title: 1 }).sort({ createdAt: -1 }).limit(300).lean();
			const fresh = dedupe(
				gathered,
				new Set(known.map((k) => k.url)),
				known.map((k) => k.title)
			)
				.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
				.slice(0, perCompany);

			for (const item of fresh) {
				if (read >= BUDGET) break;
				read++;
				const text = (!item.snippetOnly && !deps.dryRun ? await fetchArticleText(item.url, deps.fetchImpl) : null) ?? `${item.title}\n${item.snippet}`;
				const cls = await classifyArticle(deps.llm, { company: company.name, aliases: company.aliases, title: item.title, text, lang });
				if (!cls) {
					problems.push(`Could not classify: ${item.title.slice(0, 80)}`);
					continue;
				}
				if (!cls.aboutCompany || cls.relevance < MIN_RELEVANCE) {
					// Remember it (hidden) so tomorrow's run doesn't read it again.
					await MementoNewsItem.create({
						createdBy: user,
						companyId: company._id,
						url: item.url,
						title: item.title.slice(0, 500),
						source: item.source,
						publishedAt: item.publishedAt,
						relevance: cls.relevance,
						status: 'filtered'
					}).catch(() => {});
					continue;
				}
				const mentioned = matchPeople(`${item.title}\n${text}`, cls.peopleMentioned, refs);
				// Talking points: everyone mentioned, then the people I'm closest to there.
				const targets = [...mentioned, ...people.filter((p) => !p.stub && (p.closeness ?? 0) >= 3).map((p) => p._id)]
					.filter((id, i, a) => a.indexOf(id) === i)
					.slice(0, 3);
				const points: { contactId: string; text: string }[] = [];
				for (const id of targets) {
					const p = idx.contacts.find((c) => c._id === id);
					if (!p) continue;
					const job = currentJobsAt(p, company._id)[0] ?? currentJobsAt(p)[0];
					const point = await talkingPoint(deps.llm, {
						person: contactName(p),
						role: job?.role ?? '',
						company: company.name,
						mentioned: mentioned.includes(id),
						summary: cls.summary,
						lastEvent: lastEventWith(idx, id),
						lang
					});
					if (point) points.push({ contactId: id, text: point });
				}
				try {
					await MementoNewsItem.create({
						createdBy: user,
						companyId: company._id,
						url: item.url,
						title: item.title.slice(0, 500),
						source: item.source,
						publishedAt: item.publishedAt,
						lang,
						summary: cls.summary,
						category: cls.category,
						relevance: cls.relevance,
						mentionedContactIds: mentioned,
						talkingPoints: points
					});
					kept++;
				} catch (e) {
					// A duplicate URL from a parallel run: fine, it's already there.
					if ((e as { code?: number }).code !== 11000) throw e;
				}
			}
			await MementoResearchRun.updateOne({ _id: run._id }, { $set: { found, read, kept } });
		}
		const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000);
		await MementoNewsItem.deleteMany({ createdBy: user, status: { $ne: 'pinned' }, createdAt: { $lt: cutoff } });
		// Filtered ones only need to outlive the search window (a week) plus margin.
		await MementoNewsItem.deleteMany({ createdBy: user, status: 'filtered', createdAt: { $lt: new Date(Date.now() - 21 * 86_400_000) } });
		await MementoResearchRun.updateOne(
			{ _id: run._id },
			{ $set: { status: 'done', finishedAt: new Date(), found, read, kept, problems: [...new Set(problems)].slice(0, 20) } }
		);
	} catch (e) {
		await MementoResearchRun.updateOne(
			{ _id: run._id },
			{ $set: { status: 'failed', finishedAt: new Date(), found, read, kept, problems: [...new Set([...problems, e instanceof Error ? e.message : String(e)])].slice(0, 20) } }
		);
	}
	return String(run._id);
}

/**
 * Start a run in the background and return its id at once (the UI polls).
 * One run per user at a time: a second request returns the running one.
 */
export async function startResearch(user: string, o: { companyIds?: string[]; trigger: 'manual' | 'nightly' }): Promise<string> {
	await dbConnect();
	const stale = new Date(Date.now() - 60 * 60 * 1000);
	await MementoResearchRun.updateMany({ createdBy: user, status: 'running', startedAt: { $lt: stale } }, { $set: { status: 'failed', finishedAt: new Date(), problems: ['Timed out'] } });
	const running = await MementoResearchRun.findOne({ createdBy: user, status: 'running' }).lean();
	if (running) return String(running._id);
	const idx = await getIndex(user);
	const companyIds = o.companyIds ?? watchedCompanies(idx).map((c) => c._id);
	const run = await MementoResearchRun.create({ createdBy: user, trigger: o.trigger, companyIds });
	void runResearch(user, { companyIds, trigger: o.trigger, runId: String(run._id) }).catch((e) => console.error('[research] run failed', e));
	return String(run._id);
}
