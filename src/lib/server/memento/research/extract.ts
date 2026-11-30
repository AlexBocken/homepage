/**
 * Get an article's readable text, for the model to read — kept in memory
 * only, never stored. A small heuristic on jsdom (already a dependency):
 * paragraphs inside <article>/<main>, else every substantial paragraph,
 * with page chrome removed. Good enough for news pages; a page we can't read
 * falls back to the search snippet.
 */

const UA = 'Mozilla/5.0 (compatible; MementoResearch/1.0; +https://bocken.org)';
const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_CHARS = 6000;

/** Main text of an HTML page (pure; exported for tests). */
export async function extractText(html: string): Promise<string> {
	// Loaded on first use, not at startup: the scheduler imports this module from
	// hooks.server.ts, so a jsdom that fails to load must not take the server down.
	const { JSDOM } = await import('jsdom');
	const dom = new JSDOM(html);
	const doc = dom.window.document;
	for (const el of doc.querySelectorAll('script, style, noscript, nav, header, footer, aside, form, figure, iframe, [aria-hidden="true"]')) el.remove();
	const scope = doc.querySelector('article') ?? doc.querySelector('main') ?? doc.body;
	const paras = [...(scope?.querySelectorAll('p, h2, h3, li') ?? [])]
		.map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim())
		.filter((t) => t.length > 40);
	const title = (doc.querySelector('h1')?.textContent ?? doc.title ?? '').replace(/\s+/g, ' ').trim();
	const text = [title, ...paras].filter(Boolean).join('\n');
	dom.window.close();
	return text.slice(0, MAX_CHARS);
}

/** Fetch and extract; null when the page can't be read (the caller uses the snippet). */
export async function fetchArticleText(url: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
	try {
		const r = await fetchImpl(url, {
			headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
			redirect: 'follow',
			signal: AbortSignal.timeout(15_000)
		});
		if (!r.ok || !(r.headers.get('content-type') ?? '').includes('html')) return null;
		const len = Number(r.headers.get('content-length') ?? 0);
		if (len > MAX_BYTES) return null;
		const html = await r.text();
		if (html.length > MAX_BYTES) return null;
		const text = await extractText(html);
		return text.length > 200 ? text : null;
	} catch {
		return null;
	}
}
