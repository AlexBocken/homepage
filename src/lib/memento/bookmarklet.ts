/**
 * The "+ Memento" bookmarklet. Clicked on a LinkedIn profile, it reads what
 * the page shows — name, headline, the current position and company (top
 * card, else the first Experience entry), the profile photo's address — and
 * opens /memento/new with it. Nothing else leaves the page.
 *
 * LinkedIn's class names are generated and change, so this reads structure
 * instead: the h1, the text after it, aria-labels, the `#experience` anchor,
 * `/company/` links, and the `profile-displayphoto` image path. Kept as plain
 * ES2017 source (not a function's toString) so the build can't rewrite it;
 * the tests run it against sample profiles.
 */
export const BOOKMARKLET_SRC = String.raw`(function (origin) {
	var text = function (e) { return ((e && e.textContent) || '').replace(/\s+/g, ' ').trim(); };
	var main = document.querySelector('main') || document.body;
	// The name: an h1 on older pages, now the top card's h2 (a link to the profile itself).
	var h1 = main.querySelector('h1') || main.querySelector('a[href*="/in/"] h2, h2');
	var name = text(h1) || document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*[|\u2013-]\s*LinkedIn.*$/i, '').trim();
	var top = (h1 && h1.closest('section')) || main;
	var hidden = function (el) { return !el || !!el.closest('.visually-hidden, .sr-only, script, style, button, a, h1, h2, ul, ol, svg'); };

	// Headline: the first real line of text after the name in the top card.
	var skip = /^(\u00b7|\d+(st|nd|rd|th)\b|(\d\.)? ?grades?|he\/him|she\/her|they\/them|er\/ihm|sie\/ihr|contact info|kontaktinfo|coordonn)/i;
	var headline = '';
	var walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
	var after = !h1, node;
	while ((node = walker.nextNode())) {
		if (h1 && h1.contains(node)) { after = true; continue; }
		if (!after || hidden(node.parentElement)) continue;
		var s = node.textContent.replace(/\s+/g, ' ').trim();
		if (s.length < 3 || s === name || skip.test(s)) continue;
		headline = s;
		break;
	}

	// Current company from the top card: "Current company: SBB. …" (aria-label).
	var company = '', position = '';
	var labelled = top.querySelectorAll('[aria-label]');
	for (var i = 0; i < labelled.length && !company; i++) {
		var m = /(?:current company|aktuelles unternehmen|entreprise actuelle|azienda attuale)\s*:\s*([^.]+)/i.exec(labelled[i].getAttribute('aria-label'));
		if (m) company = m[1].trim();
	}

	// The first Experience entry. Its lines (<p>, or older markup's aria-hidden
	// spans) are either "Title", "Company · Full-time", dates — one role — or
	// "Company", "7 yrs" and the roles in a list below — several at one company.
	var heads = main.querySelectorAll('h2, h3, [id="experience"]');
	var section = null;
	for (var k = 0; k < heads.length && !section; k++) {
		var hk = heads[k];
		if (hk.id === 'experience' || /_experience$/i.test(hk.getAttribute('componentkey') || '') || /^(experience|berufserfahrung|erfahrung|expérience|esperienza)$/i.test(text(hk))) section = hk.closest('section');
	}
	var lines = function (el) {
		var ps = el.matches('p') ? [el] : el.querySelectorAll('p');
		var list = ps.length ? ps : el.querySelectorAll('span[aria-hidden="true"]');
		return Array.prototype.map.call(list, text).filter(Boolean);
	};
	var year = /\b(19|20)\d\d\b/;
	var jobs = [];
	if (section) {
		// Entries: LinkedIn's collection items, or (older markup) the top-level list items.
		var entries = section.querySelectorAll('[componentkey^="entity-collection-item"]');
		if (!entries.length) {
			var ul = section.querySelector('ul');
			entries = ul ? Array.prototype.filter.call(ul.children, function (c) { return c.tagName === 'LI'; }) : [];
		}
		var job = function (role, co, ls) {
			var range = ls.filter(function (l) { return year.test(l); })[0] || '';
			if (role && jobs.length < 15) jobs.push({ r: role.slice(0, 150), c: co.slice(0, 150), d: range.slice(0, 80) });
		};
		Array.prototype.forEach.call(entries, function (e) {
			var roles = e.querySelectorAll('ul li');
			if (roles.length) {
				// Several roles at one company: its name heads the entry, the roles follow.
				var head = Array.prototype.filter.call(e.querySelectorAll('p, span[aria-hidden="true"]'), function (x) {
					var u = x.closest('ul');
					return !(u && e.contains(u)) && text(x);
				}).map(text);
				var co = head[0] || '';
				Array.prototype.forEach.call(roles, function (li) { var l = lines(li); job(l[0] || '', co, l); });
			} else {
				var l = lines(e);
				var co1 = l[1] && !year.test(l[1]) ? l[1].split(' · ')[0].trim() : '';
				job(l[0] || '', co1, l);
			}
		});
		if (jobs.length) {
			position = jobs[0].r;
			company = company || jobs[0].c;
		}
		if (!company) {
			var logo = section.querySelector('a[href*="/company/"] img[alt], a[href*="/company/"] [aria-label]');
			if (logo) company = (logo.getAttribute('alt') || logo.getAttribute('aria-label') || '').replace(/^(logo (von|de|di) )|( logo)$/gi, '').trim();
		}
	}

	// Profile photo: the top card's (its srcset goes up to 400 px), else the
	// first LinkedIn profile image that isn't someone else's (mutual connections).
	var photo = '';
	var pick = function (img) {
		var best = '', w = 0;
		(img.getAttribute('srcset') || '').split(',').forEach(function (c) {
			var m = /^\s*(\S+)\s+(\d+)w/.exec(c);
			if (m && +m[2] > w) { w = +m[2]; best = m[1]; }
		});
		return best || img.currentSrc || img.src || '';
	};
	var isPhoto = function (u) { return /^https:\/\/media\.licdn\.com\/.*profile-displayphoto/.test(u); };
	var card = main.querySelector('[componentkey="topcard-logo-image-referencekey"], a[aria-label="Profile photo"], a[aria-label="Profilbild"], a[aria-label="Profilfoto"]');
	var cardImg = card && card.querySelector('img');
	if (cardImg && isPhoto(pick(cardImg))) photo = pick(cardImg);
	if (!photo) {
		var imgs = main.querySelectorAll('img');
		for (var j = 0; j < imgs.length && !photo; j++) {
			if (imgs[j].closest('a[href*="/search/"], a[href*="/messaging/"], aside, li')) continue;
			if (isPhoto(pick(imgs[j]))) photo = pick(imgs[j]);
		}
	}

	var q = {
		linkedin: location.origin + location.pathname,
		name: name,
		headline: headline,
		position: position,
		company: company,
		jobs: jobs.length ? JSON.stringify(jobs) : '',
		photo: photo
	};
	var qs = Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
	window.open(origin + '/memento/new?' + qs, '_blank');
})`;

/** The bookmark's address for a given site origin. */
export function bookmarkletHref(origin: string): string {
	return 'javascript:' + encodeURIComponent(`${BOOKMARKLET_SRC}(${JSON.stringify(origin)})`);
}
