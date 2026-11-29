import { describe, expect, it } from 'vitest';
import { renderMarkdown as md } from './markdown';

describe('renderMarkdown', () => {
	it('formats the basics', () => {
		expect(md('**Hates** surprises, *pre-wire* `everything`')).toBe(
			'<p><strong>Hates</strong> surprises, <em>pre-wire</em> <code>everything</code></p>'
		);
		expect(md('line one\nline two\n\nnext')).toBe('<p>line one<br>line two</p>\n<p>next</p>');
		expect(md('# Kids\n- Mia\n- Leo\n\n1. first\n2. second')).toBe(
			'<h3>Kids</h3>\n<ul><li>Mia</li><li>Leo</li></ul>\n<ol><li>first</li><li>second</li></ol>'
		);
		expect(md('> said: "budget is tight"')).toBe('<blockquote>said: &quot;budget is tight&quot;</blockquote>');
	});

	it('links only to safe schemes', () => {
		expect(md('[site](https://example.com)')).toContain('<a href="https://example.com" rel="noopener noreferrer" target="_blank">site</a>');
		expect(md('see https://example.com/x?a=1&b=2')).toContain('href="https://example.com/x?a=1&amp;b=2"');
		expect(md('[x](javascript:alert(1))')).not.toContain('<a');
		expect(md('[x](mailto:a@b.ch)')).toContain('href="mailto:a@b.ch"');
	});

	it('never lets markup through', () => {
		const evil = md('<img src=x onerror=alert(1)> <script>alert(1)</script> **<b onclick=x>**');
		expect(evil).not.toMatch(/<(img|script|b )/);
		expect(evil).toContain('&lt;img');
		expect(md('[a"><svg onload=x>](https://e.com)')).not.toContain('<svg');
		expect(md('[x](https://e.com" onmouseover="alert(1))')).not.toContain('onmouseover="');
	});

	it('leaves code alone', () => {
		expect(md('`**not bold**`')).toBe('<p><code>**not bold**</code></p>');
	});
});
