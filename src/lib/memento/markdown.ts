/**
 * A small, safe Markdown renderer for notes. Safety comes from the order:
 * the whole text is HTML-escaped first, and only then are a few patterns
 * turned back into tags this module writes itself — so no markup from a
 * note can ever reach the page. Links keep only http(s), mailto and tel.
 *
 * Supported: paragraphs (single newlines → <br>), # headings, - / * / 1.
 * lists, > quotes, **bold**, *italic* / _italic_, `code`, [text](url) and
 * bare https:// links.
 */

const esc = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const SAFE_URL = /^(https?:\/\/|mailto:|tel:)/i;

/** Inline formatting on an already-escaped line. */
function inline(s: string): string {
	// Code spans first, so their content isn't formatted further.
	const codes: string[] = [];
	s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
	s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
		const raw = url.replace(/&amp;/g, '&');
		return SAFE_URL.test(raw) ? `<a href="${url}" rel="noopener noreferrer" target="_blank">${text}</a>` : m;
	});
	// Bare links not already inside an href.
	s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, pre, url) => `${pre}<a href="${url}" rel="noopener noreferrer" target="_blank">${url}</a>`);
	s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
	s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>');
	s = s.replace(/(^|[^_\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>');
	return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

export function renderMarkdown(text: string): string {
	const lines = esc(text.replace(/\r\n?/g, '\n')).split('\n');
	const out: string[] = [];
	let para: string[] = [];
	let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
	let quote: string[] = [];

	const flushPara = () => {
		if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
		para = [];
	};
	const flushList = () => {
		if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
		list = null;
	};
	const flushQuote = () => {
		if (quote.length) out.push(`<blockquote>${quote.map(inline).join('<br>')}</blockquote>`);
		quote = [];
	};
	const flush = () => {
		flushPara();
		flushList();
		flushQuote();
	};

	for (const line of lines) {
		const t = line.trim();
		if (!t) {
			flush();
			continue;
		}
		const h = /^(#{1,3})\s+(.*)$/.exec(t);
		if (h) {
			flush();
			// Notes sit inside a page: their headings start well below the page's.
			out.push(`<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`);
			continue;
		}
		const ul = /^[-*]\s+(.*)$/.exec(t);
		const ol = /^\d+[.)]\s+(.*)$/.exec(t);
		if (ul || ol) {
			flushPara();
			flushQuote();
			const tag = ul ? 'ul' : 'ol';
			if (!list || list.tag !== tag) {
				flushList();
				list = { tag, items: [] };
			}
			list.items.push((ul ?? ol)![1]);
			continue;
		}
		const q = /^&gt;\s?(.*)$/.exec(t);
		if (q) {
			flushPara();
			flushList();
			quote.push(q[1]);
			continue;
		}
		flushList();
		flushQuote();
		para.push(t);
	}
	flush();
	return out.join('\n');
}
