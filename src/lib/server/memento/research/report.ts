/**
 * Annual and half-year reports: find the PDF (SearXNG, or a link / upload
 * from the user), read the pages that matter with the local model, check
 * every fact against its page, and keep a short brief with page numbers.
 *
 * A report is 100–300 pages and the model sees ~8k tokens, so this is
 * map → reduce: pages are scored in code, ~10 sections are read one call
 * each, one call picks the facts worth keeping. ~15 calls, a few minutes,
 * once a year per company. A found report is only suggested; it is read
 * after the user confirms it's the right one.
 */
import { RESEARCH_DRY_RUN, RESEARCH_MODEL, SEARXNG_URL } from '$app/env/private';
import { dbConnect } from '#utils/db.ts';
import { MementoReport } from '#models/MementoReport.ts';
import { MementoCompany } from '#models/MementoCompany.ts';
import { getIndex } from '#lib/server/memento/repo.ts';
import { readReportPdf, isPdf, MAX_REPORT_BYTES } from '#lib/server/memento/reportFiles.ts';
import { currentJobsAt } from '#lib/memento/org.ts';
import { contactName, type CompanyDTO, type ContactDTO, type ReportFactDTO, type ReportKind } from '#lib/memento/types.ts';
import { parseSearxng } from './sources';
import { ollamaLlm, type Llm } from './llm';
import { matchPeople, type PersonRef } from './match';
import { DEFAULT_MODEL, watchedCompanies } from './run';
import { brief, extractFacts, reportDryRunLlm, reportPoint, type RawFact } from './reportLlm';
import { bestCandidate, chunksFor, pageOfQuote, pdfLinks, pickPages, reportsInSeason, squash, valueOnPage, type Candidate } from './reportText';

const MAX_SECTIONS = 10;
/** Two short sentences say the same (≥ 60 % shared words). */
function similarText(a: string, b: string): boolean {
	const A = new Set(squashWords(a));
	const B = new Set(squashWords(b));
	if (!A.size || !B.size) return false;
	let common = 0;
	for (const w of A) if (B.has(w)) common++;
	return common / Math.min(A.size, B.size) >= 0.6;
}
const squashWords = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);

const CAPS: Record<ReportFactDTO['kind'], number> = { figure: 6, strategy: 5, outlook: 3, relevant: 5, risk: 3, leadership: 30 };
const UA = 'Mozilla/5.0 (compatible; MementoResearch/1.0; +https://bocken.org)';

export interface ReportDeps {
	llm: Llm;
	fetchImpl?: typeof fetch;
	searxngUrl?: string;
	dryRun?: boolean;
	/** PDF → text per page. Swappable in tests. */
	pagesOf?: (pdf: Uint8Array) => Promise<string[]>;
}

export function reportDeps(): ReportDeps {
	const dryRun = RESEARCH_DRY_RUN === '1';
	return {
		llm: dryRun ? reportDryRunLlm : ollamaLlm(RESEARCH_MODEL || DEFAULT_MODEL, 1200),
		searxngUrl: SEARXNG_URL || undefined,
		dryRun
	};
}

async function pdfPages(pdf: Uint8Array): Promise<string[]> {
	const { extractText, getDocumentProxy } = await import('unpdf');
	const doc = await getDocumentProxy(pdf);
	const { text } = await extractText(doc, { mergePages: false });
	return text as string[];
}

// ------------------------------------------------------------------ finding

const reportQueries = (company: CompanyDTO, kind: ReportKind, year: number) =>
	kind === 'annual'
		? [`"${company.name}" Geschäftsbericht ${year}`, `"${company.name}" annual report ${year} pdf`]
		: [`"${company.name}" Halbjahresbericht ${year}`, `"${company.name}" half-year report ${year} pdf`];

/** Search for one report; the best-scoring hit, or null. Needs SearXNG (news search doesn't find PDFs). */
export async function searchReport(company: CompanyDTO, kind: ReportKind, year: number, deps: ReportDeps): Promise<Candidate | null> {
	if (deps.dryRun) return { url: `https://example.com/dry-run/${company._id}/${kind}-${year}.pdf`, title: `${company.name} ${kind === 'annual' ? 'Geschäftsbericht' : 'Halbjahresbericht'} ${year}` };
	if (!deps.searxngUrl) return null;
	const f = deps.fetchImpl ?? fetch;
	const found: Candidate[] = [];
	for (const q of reportQueries(company, kind, year)) {
		const u = new URL('/search', deps.searxngUrl);
		u.searchParams.set('q', q);
		u.searchParams.set('format', 'json');
		try {
			const r = await f(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
			if (r.ok) found.push(...parseSearxng(await r.json()).map((x) => ({ url: x.url, title: x.title })));
		} catch {
			/* one query failing is fine */
		}
	}
	return bestCandidate(found, { company: company.name, website: company.website, kind, year });
}

/**
 * Look for a company's report and keep it as a suggestion. Nothing happens
 * when one for that kind and year already exists (also a dismissed one).
 */
export async function findReport(user: string, company: CompanyDTO, kind: ReportKind, year: number, deps = reportDeps()): Promise<string | null> {
	await dbConnect();
	if (await MementoReport.exists({ createdBy: user, companyId: company._id, kind, year })) return null;
	const hit = await searchReport(company, kind, year, deps);
	await MementoCompany.updateOne({ _id: company._id, createdBy: user }, { $set: { reportCheckedAt: new Date() } });
	if (!hit) return null;
	const doc = await MementoReport.create({ createdBy: user, companyId: company._id, kind, year, title: hit.title.slice(0, 500), url: hit.url, status: 'suggested' });
	return String(doc._id);
}

/** "Find report" on a company page: last year's annual report, or the one before early in the year. */
export async function findReportNow(user: string, companyId: string, deps = reportDeps()): Promise<{ id: string | null; searched: boolean }> {
	const idx = await getIndex(user);
	const company = idx.companies.find((c) => c._id === companyId);
	if (!company) return { id: null, searched: false };
	if (!deps.searxngUrl && !deps.dryRun) return { id: null, searched: false };
	const y = new Date().getFullYear();
	for (const year of [y - 1, y - 2]) {
		const existing = await MementoReport.findOne({ createdBy: user, companyId, kind: 'annual', year }).lean();
		if (existing && existing.status !== 'dismissed') return { id: String(existing._id), searched: true };
		if (existing) continue;
		const id = await findReport(user, company, 'annual', year, deps);
		if (id) return { id, searched: true };
	}
	return { id: null, searched: true };
}

/** Nightly: for watched companies in reporting season, look (at most weekly) for the new report. */
export async function findReportsInSeason(user: string, deps = reportDeps()): Promise<string[]> {
	const wanted = reportsInSeason();
	if (!wanted.length || (!deps.searxngUrl && !deps.dryRun)) return [];
	await dbConnect();
	const idx = await getIndex(user);
	const weekAgo = Date.now() - 7 * 86_400_000;
	const checked = new Map(
		(await MementoCompany.find({ createdBy: user }, { reportCheckedAt: 1 }).lean()).map((c) => [String(c._id), c.reportCheckedAt ? new Date(c.reportCheckedAt).getTime() : 0])
	);
	const found: string[] = [];
	for (const company of watchedCompanies(idx)) {
		if ((checked.get(company._id) ?? 0) > weekAgo) continue;
		for (const { kind, year } of wanted) {
			const id = await findReport(user, company, kind, year, deps).catch(() => null);
			if (id) found.push(id);
		}
	}
	return found;
}

// ------------------------------------------------------------------ reading

/** The PDF behind a link; an investor-relations page is followed to its best PDF link. */
async function download(url: string, o: { company: CompanyDTO; kind: ReportKind; year: number; fetchImpl?: typeof fetch }): Promise<{ bytes: Uint8Array; url: string }> {
	const f = o.fetchImpl ?? fetch;
	const get = async (u: string) => {
		const r = await f(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(90_000), redirect: 'follow' });
		if (!r.ok) throw new Error(`Download failed (${r.status})`);
		const len = Number(r.headers.get('content-length') ?? 0);
		if (len > MAX_REPORT_BYTES) throw new Error('The PDF is too large');
		const bytes = new Uint8Array(await r.arrayBuffer());
		if (bytes.length > MAX_REPORT_BYTES) throw new Error('The PDF is too large');
		return bytes;
	};
	const first = await get(url);
	if (isPdf(first)) return { bytes: first, url };
	const html = new TextDecoder().decode(first.subarray(0, 2_000_000));
	const pdf = bestCandidate(pdfLinks(html, url), { company: o.company.name, website: o.company.website || url, kind: o.kind, year: o.year });
	if (!pdf) throw new Error('No PDF at this link');
	const second = await get(pdf.url);
	if (!isPdf(second)) throw new Error('No PDF at this link');
	return { bytes: second, url: pdf.url };
}

function dryRunPages(company: CompanyDTO, people: ContactDTO[], year: number): string[] {
	const filler = (n: number) => Array.from({ length: n }, (_, i) => `Weitere Ausführungen zum Geschäftsjahr ${year}, Abschnitt ${i + 1}, mit Erläuterungen.`).join(' ');
	return [
		`${company.name} Geschäftsbericht ${year}`,
		`Brief an die Aktionärinnen und Aktionäre. Das Jahr ${year} war für ${company.name} ein Jahr des Umbaus und der Konzentration auf das Kerngeschäft. ${filler(8)}`,
		`Kennzahlen auf einen Blick. Der Umsatz stieg auf CHF 4.2 Mrd. und lag damit 3 Prozent über dem Vorjahr. ${filler(8)}`,
		`Strategie ${year + 3}. ${company.name} will die digitale Transformation beschleunigen und die Informationssicherheit stärken. ${filler(8)}`,
		`Konzernleitung\n${people.slice(0, 2).map((p) => `${contactName(p)} – Mitglied der Konzernleitung`).join('\n')}\n${filler(6)}`,
		`Ausblick. Für ${year + 1} erwartet ${company.name} ein moderates Wachstum bei stabilen Margen. ${filler(8)}`,
		...Array.from({ length: 6 }, (_, i) => `Anhang zur Jahresrechnung ${i + 1}. 1 234 5 678 9 012 3 456 7 890 1 234 5 678 9 012 ${filler(2)}`)
	];
}

const peopleAt = (contacts: ContactDTO[], companyId: string) =>
	contacts
		.filter((c) => !c.archived && currentJobsAt(c, companyId).length)
		.sort((a, b) => (b.closeness ?? 0) - (a.closeness ?? 0) || (b.lastContactAt ?? '').localeCompare(a.lastContactAt ?? ''));

/** Read one report into its brief. Status and progress are written as it goes. */
export async function readReport(user: string, reportId: string, deps = reportDeps()): Promise<void> {
	await dbConnect();
	const report = await MementoReport.findOne({ _id: reportId, createdBy: user }).lean();
	if (!report) return;
	const set = (fields: Record<string, unknown>) => MementoReport.updateOne({ _id: reportId, createdBy: user }, { $set: fields });
	const problems: string[] = [];
	try {
		const idx = await getIndex(user);
		const company = idx.companies.find((c) => c._id === String(report.companyId));
		if (!company) throw new Error('Company not found');
		const lang = idx.settings?.research?.lang === 'en' ? 'en' : 'de';
		const kind = report.kind as ReportKind;
		const people = peopleAt(idx.contacts, company._id);
		await set({ status: 'reading', startedAt: new Date(), lang, problems: [], progress: { done: 0, total: 0 } });

		let pages: string[];
		if (deps.dryRun) pages = dryRunPages(company, people, report.year);
		else {
			let pdf: Uint8Array;
			if (report.file) pdf = await readReportPdf(user, report.file);
			else {
				const got = await download(report.url, { company, kind, year: report.year, fetchImpl: deps.fetchImpl });
				pdf = got.bytes;
				// A pasted investor page: link to the PDF itself from now on (page links need it).
				if (got.url !== report.url) await set({ url: got.url });
			}
			pages = await (deps.pagesOf ?? pdfPages)(pdf);
		}
		if (pages.join('').replace(/\s/g, '').length < 2000) throw new Error('The PDF has (almost) no text — a scan?');

		const topics = [...new Set((idx.projects ?? []).filter((p) => p.clientId === company._id).flatMap((p) => p.topics))].slice(0, 8);
		const chunks = chunksFor(pages, pickPages(pages, MAX_SECTIONS, topics));
		const refs: PersonRef[] = idx.contacts.map((c) => ({ id: c._id, given: c.name.given, family: c.name.family, aliases: c.aliases }));
		const total = chunks.length + 1 + Math.min(3, people.length);
		await set({ pages: pages.length, progress: { done: 0, total } });

		// Map: facts per section, kept only when the quote is on the page.
		const facts: (RawFact & { page: number; contactId: string | null })[] = [];
		let done = 0;
		for (const ch of chunks) {
			const raw = await extractFacts(deps.llm, { company: company.name, kind, year: report.year, topics, text: ch.text, lang });
			if (!raw) problems.push(`Could not read p. ${ch.pages.join('–')}`);
			for (const f of raw ?? []) {
				const page = pageOfQuote(f.quote, pages, ch.pages);
				if (!page) continue;
				if (f.kind === 'figure' && (!f.value || !valueOnPage(f.value, pages[page - 1]))) continue;
				if (f.kind === 'leadership' && (!f.name || !squash(pages[page - 1]).includes(squash(f.name)))) continue;
				const contactId = f.kind === 'leadership' ? (matchPeople(f.name, [f.name], refs)[0] ?? null) : null;
				facts.push({ ...f, page, contactId });
			}
			await set({ progress: { done: ++done, total } });
		}
		// People I know at the company, named anywhere in the report.
		const listed = new Set(facts.map((f) => f.contactId).filter(Boolean));
		const atRefs = refs.filter((r) => people.some((p) => p._id === r.id));
		for (let i = 0; i < pages.length && atRefs.length; i++) {
			for (const id of matchPeople(pages[i], [], atRefs)) {
				if (listed.has(id)) continue;
				listed.add(id);
				const p = people.find((x) => x._id === id)!;
				facts.push({ kind: 'leadership', text: '', quote: '', label: '', value: '', change: '', name: contactName(p), role: '', page: i + 1, contactId: id });
			}
		}

		// Dedupe: same figure label, or near-identical text; the same quote under two
		// kinds (strategy and relevant) counts once, as the more specific one.
		const rank = (k: string) => ['relevant', 'figure', 'outlook', 'risk', 'strategy', 'leadership'].indexOf(k);
		facts.sort((a, b) => rank(a.kind) - rank(b.kind));
		const uniq: typeof facts = [];
		for (const f of facts) {
			if (f.quote && f.kind !== 'leadership' && uniq.some((u) => u.kind !== f.kind && u.quote && squash(u.quote) === squash(f.quote) && squash(u.text).slice(0, 40) !== '' && similarText(u.text, f.text))) continue;
			const key = f.kind === 'figure' ? squash(f.label) : f.kind === 'leadership' ? squash(f.name) : squash(f.text).slice(0, 60);
			if (key && uniq.some((u) => u.kind === f.kind && (u.kind === 'figure' ? squash(u.label) : u.kind === 'leadership' ? squash(u.name) : squash(u.text).slice(0, 60)) === key)) continue;
			uniq.push(f);
		}

		// Reduce: the summary, and which facts to keep (leadership always).
		const numbered = uniq.map((f, id) => ({ id, kind: f.kind, text: f.kind === 'figure' ? `${f.label}: ${f.value}${f.change ? ` (${f.change})` : ''}` : f.text })).filter((f) => uniq[f.id].kind !== 'leadership');
		const b = numbered.length ? await brief(deps.llm, { company: company.name, kind, year: report.year, facts: numbered, lang }) : null;
		if (numbered.length && !b) problems.push('Could not write the summary');
		await set({ progress: { done: ++done, total } });
		// The brief's order first; checked figures are always kept (they're the cheapest, surest facts).
		const figureIds = numbered.filter((f) => f.kind === 'figure').map((f) => f.id);
		const order = [...(b?.keep.length ? b.keep : numbered.map((f) => f.id)), ...figureIds].filter((id, i, a) => a.indexOf(id) === i);
		const perKind = new Map<string, number>();
		const kept: typeof uniq = [];
		for (const id of order) {
			const f = uniq[id];
			const n = perKind.get(f.kind) ?? 0;
			if (n >= CAPS[f.kind]) continue;
			perKind.set(f.kind, n + 1);
			kept.push(f);
		}
		kept.push(...uniq.filter((f) => f.kind === 'leadership'));
		if (!kept.length) throw new Error('Nothing in the report could be confirmed');

		// Talking points: people named in the report first, then the ones I'm closest to.
		const targets = [...kept.filter((f) => f.contactId).map((f) => f.contactId!), ...people.filter((p) => !p.stub && (p.closeness ?? 0) >= 3).map((p) => p._id)]
			.filter((id, i, a) => a.indexOf(id) === i)
			.slice(0, 3);
		const highlights = kept.filter((f) => f.kind !== 'leadership' && f.kind !== 'figure').slice(0, 6).map((f) => f.text);
		const points: { contactId: string; text: string }[] = [];
		for (const id of targets) {
			const p = idx.contacts.find((c) => c._id === id);
			if (!p) continue;
			const job = currentJobsAt(p, company._id)[0] ?? currentJobsAt(p)[0];
			const listedAs = kept.find((f) => f.contactId === id)?.role ?? '';
			const point = await reportPoint(deps.llm, { person: contactName(p), role: job?.role ?? '', company: company.name, listedAs, summary: b?.summary ?? '', facts: highlights, lang });
			if (point) points.push({ contactId: id, text: point });
			await set({ progress: { done: ++done, total } });
		}

		await set({
			status: 'ready',
			readAt: new Date(),
			summary: b?.summary ?? '',
			facts: kept.map(({ kind: k, text, label, value, change, name, role, contactId, page }) => ({ kind: k, text, label, value, change, name, role, contactId, page })),
			talkingPoints: points,
			problems: problems.slice(0, 20),
			progress: { done: total, total }
		});
	} catch (e) {
		await set({ status: 'failed', problems: [...problems, e instanceof Error ? e.message : String(e)].slice(0, 20) });
	}
}

/** Start reading in the background (the UI polls). A read stuck for an hour is marked failed. */
export async function startReportRead(user: string, reportId: string): Promise<void> {
	await dbConnect();
	const stale = new Date(Date.now() - 60 * 60 * 1000);
	await MementoReport.updateMany({ createdBy: user, status: 'reading', startedAt: { $lt: stale } }, { $set: { status: 'failed', problems: ['Timed out'] } });
	const r = await MementoReport.findOneAndUpdate(
		{ _id: reportId, createdBy: user, status: { $in: ['suggested', 'queued', 'failed', 'ready'] } },
		{ $set: { status: 'queued', progress: { done: 0, total: 0 }, problems: [] } }
	).lean();
	if (!r) return;
	void readReport(user, reportId).catch((e) => console.error('[reports] read failed', e));
}
