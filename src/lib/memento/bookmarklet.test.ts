// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.linkedin.com/in/lena-brunner-1a2b3c/"}
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOOKMARKLET_SRC, bookmarkletHref } from './bookmarklet';
import { parseQuickAdd } from './quickadd';

const PHOTO = 'https://media.licdn.com/dms/image/v2/D4E03AQ/profile-displayphoto-shrink_400_400/0/1?e=1790000000&v=beta&t=abc';

/** A profile's top card in LinkedIn's shape (generated class names, structure as on the site). */
const topCard = (headline: string) => `
	<section class="x7f3a">
		<img width="400" src="${PHOTO}" alt="Lena Brunner">
		<img width="200" src="https://static.licdn.com/aero-v1/sc/h/ghost-person.svg" alt="">
		<div><h1 class="q9z">Lena Brunner</h1><span class="p1">She/Her</span> <span>· 2nd</span></div>
		<div class="k2">${headline}</div>
		<span class="visually-hidden">Lena Brunner, hidden duplicate</span>
		<button aria-label="Current company: SBB CFF FFS. Click to skip to experience card"><span>SBB CFF FFS</span></button>
		<a href="#contact">Contact info</a>
	</section>`;

const experience = (items: string) => `
	<section><div id="experience" class="pv-anchor"></div><h2>Experience</h2><ul>${items}</ul></section>`;
const hiddenSpans = (...xs: string[]) => xs.map((x) => `<span aria-hidden="true">${x}</span><span class="visually-hidden">${x}</span>`).join('');

function run(html: string, title = '(3) Lena Brunner | LinkedIn'): URLSearchParams {
	document.body.innerHTML = `<main>${html}</main>`;
	document.title = title;
	const open = vi.fn();
	vi.stubGlobal('open', open);
	new Function(`${BOOKMARKLET_SRC}("https://bocken.org")`)();
	const url = new URL(open.mock.calls[0][0]);
	expect(url.origin + url.pathname).toBe('https://bocken.org/memento/new');
	return url.searchParams;
}

afterEach(() => vi.unstubAllGlobals());

describe('the bookmarklet on a LinkedIn profile', () => {
	it('one role: position, company (top card), headline, photo', () => {
		const p = run(
			topCard('Making identity simple | Zero Trust') +
				experience(`<li><a href="/company/sbb/"><img alt="SBB CFF FFS logo"></a>${hiddenSpans('Head of IAM', 'SBB CFF FFS · Full-time', 'Jan 2021 - Present · 4 yrs 11 mos', 'Bern, Switzerland')}</li><li>${hiddenSpans('Older role', 'Other AG')}</li>`)
		);
		expect(Object.fromEntries(p)).toMatchObject({
			linkedin: 'https://www.linkedin.com/in/lena-brunner-1a2b3c/',
			name: 'Lena Brunner',
			headline: 'Making identity simple | Zero Trust',
			position: 'Head of IAM',
			company: 'SBB CFF FFS',
			photo: PHOTO
		});
		expect(parseQuickAdd(p)).toEqual({
			linkedinUrl: 'https://www.linkedin.com/in/lena-brunner-1a2b3c',
			given: 'Lena',
			family: 'Brunner',
			role: 'Head of IAM',
			companyName: 'SBB CFF FFS',
			ended: false,
			photoUrl: PHOTO,
			jobs: [
				{ role: 'Head of IAM', companyName: 'SBB CFF FFS', from: { precision: 'month', start: '2021-01-01', end: '2021-01-31' }, to: null, ended: false },
				{ role: 'Older role', companyName: 'Other AG', from: null, to: null, ended: false }
			]
		});
	});

	it('several roles at one company: the newest role, the group’s company', () => {
		const card = topCard('IAM | Security').replace(/<button[^]*?<\/button>/, '');
		const p = run(
			card +
				experience(
					`<li><a href="/company/ubs/"><img alt="Logo von UBS"></a>${hiddenSpans('UBS', 'Full-time · 7 yrs')}<ul><li>${hiddenSpans('Managing Director, Group Identity', 'Jan 2023 - Present')}</li><li>${hiddenSpans('Director', '2018 - 2023')}</li></ul></li>`
				)
		);
		expect(p.get('position')).toBe('Managing Director, Group Identity');
		expect(p.get('company')).toBe('UBS');
		expect(p.get('headline')).toBe('IAM | Security');
	});

	it('without Experience: the headline and the title still work', () => {
		const p = run('<section><div class="k2">CISO bei Swisscom</div></section>', '(2) Reto Fischer | LinkedIn');
		expect(p.get('name')).toBe('Reto Fischer');
		expect(p.get('position')).toBeNull();
		expect(p.get('photo')).toBeNull();
		expect(parseQuickAdd(p)).toMatchObject({ given: 'Reto', family: 'Fischer', role: 'CISO', companyName: 'Swisscom' });
	});

	it('LinkedIn’s 2026 layout: h2 name, <p> lines, componentkey anchors, srcset photo', () => {
		const big = 'https://media.licdn.com/dms/image/v2/D4E/profile-displayphoto-shrink_800_800/B4E/0/1?e=1&v=beta&t=big';
		const small = 'https://media.licdn.com/dms/image/v2/D4E/profile-displayphoto-shrink_100_100/B4E/0/1?e=1&v=beta&t=small';
		const p = run(
			`<section aria-label="Primary content"><div>
				<a href="https://www.linkedin.com/in/x/" aria-label="Profile photo" componentkey="topcard-logo-image-referencekey"><figure aria-hidden="true"><svg></svg></figure><figure><img src="${small}" srcset="${small} 100w, ${big} 800w" alt=""></figure></a>
				<a href="https://www.linkedin.com/in/x/"><h2>Rita Muster-Keller</h2></a>
				<p>She/Her</p><p>· 1st</p><p>· 2nd</p>
				<p>Digital trust | Speaker | Board member</p><p>Switzerland</p>
				<a href="/search/results/people/"><img src="https://media.licdn.com/dms/image/v2/OTHER/profile-displayphoto-shrink_100_100/0/1?t=o" alt=""></a>
			</div></section>
			<section><div><h2 componentkey="ProfileNullStateCardAnchor_Experience">Experience</h2></div><div>
				<div componentkey="entity-collection-item-1a">
					<div><a href="https://www.linkedin.com/company/1/"><svg aria-label="Muster AG logo"></svg><p>Muster AG</p><p>9 yrs 11 mos</p></a></div>
					<ul><li><div><a href="https://www.linkedin.com/company/1/"><div><p>Partner, Digital Trust</p><p>Full-time</p><p>Jul 2019 - Jul 2026 · 7 yrs 1 mo</p><p>Zurich, Switzerland</p></div></a><div><p><span>Long description of 2019 work …</span></p></div></div></li>
					<li><div><a href="https://www.linkedin.com/company/1/"><div><p>Director</p><p>Sep 2016 - Jul 2019 · 2 yrs 11 mos</p></div></a></div></li></ul>
				</div>
				<div componentkey="entity-collection-item--2b"><div><p>Board member</p><p>Verein Beispiel</p><p>Sep 2005 - Apr 2026 · 20 yrs 8 mos</p><p>Switzerland</p></div></div>
				<div componentkey="entity-collection-item-3c">
					<div><a href="https://www.linkedin.com/company/2/"><p>Beispiel Software</p><p>18 yrs 1 mo</p><p>Switzerland</p></a></div>
					<ul><li><a href="https://www.linkedin.com/company/2/"><p>Architect</p><p>2008 – 2016</p></a></li><li><a href="https://www.linkedin.com/company/2/"><p>Consultant</p><p>1998 – 2008</p></a></li></ul>
				</div>
			</div>
			</section>`,
			'Rita Muster-Keller | LinkedIn'
		);
		expect(Object.fromEntries(p)).toMatchObject({
			name: 'Rita Muster-Keller',
			headline: 'Digital trust | Speaker | Board member',
			position: 'Partner, Digital Trust',
			company: 'Muster AG',
			photo: big
		});
		expect(JSON.parse(p.get('jobs')!)).toEqual([
			{ r: 'Partner, Digital Trust', c: 'Muster AG', d: 'Jul 2019 - Jul 2026 · 7 yrs 1 mo' },
			{ r: 'Director', c: 'Muster AG', d: 'Sep 2016 - Jul 2019 · 2 yrs 11 mos' },
			{ r: 'Board member', c: 'Verein Beispiel', d: 'Sep 2005 - Apr 2026 · 20 yrs 8 mos' },
			{ r: 'Architect', c: 'Beispiel Software', d: '2008 – 2016' },
			{ r: 'Consultant', c: 'Beispiel Software', d: '1998 – 2008' }
		]);
		expect(parseQuickAdd(p)).toMatchObject({ given: 'Rita', family: 'Muster-Keller', role: 'Partner, Digital Trust', companyName: 'Muster AG', ended: true });
	});

	it('one current role in the new layout: not ended', () => {
		const p = run(
			`<section><a href="/in/x/"><h2>Beat Beispiel</h2></a><p>CISO</p></section>
			<section><h2 componentkey="ProfileNullStateCardAnchor_Experience">Experience</h2>
				<div componentkey="entity-collection-item-9"><a href="https://www.linkedin.com/company/2/"><p>Chief Information Security Officer</p><p>Beispiel Bank · Full-time</p><p>Mar 2022 - Present · 4 yrs 9 mos</p></a></div>
			</section>`
		);
		expect(Object.fromEntries(p)).toMatchObject({ position: 'Chief Information Security Officer', company: 'Beispiel Bank' });
		expect(parseQuickAdd(p)?.jobs).toMatchObject([{ role: 'Chief Information Security Officer', companyName: 'Beispiel Bank', ended: false, from: { start: '2022-03-01' } }]);
	});

	it('the bookmark itself is one encoded javascript: URL', () => {
		const href = bookmarkletHref('https://bocken.org');
		expect(href.startsWith('javascript:')).toBe(true);
		expect(href).not.toMatch(/\s/);
		expect(decodeURIComponent(href.slice(11))).toContain('("https://bocken.org")');
	});
});
