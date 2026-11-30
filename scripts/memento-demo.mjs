#!/usr/bin/env node
// Fill a user's Memento with fictional demo data, for trying the UI on the
// dev server. Every document it writes carries `demo: true` (not in the app
// schemas, so the app never shows it), and each run first deletes the
// previous demo documents — real entries are never touched.
//
// Usage:
//   set -a; . ./.env; set +a
//   node scripts/memento-demo.mjs [--user alexander]   # (re)seed
//   node scripts/memento-demo.mjs --remove             # delete demo data only
//
// All people are invented. Client companies are real names only so the
// search reads naturally ("who worked on SBB?").

import mongoose from 'mongoose';
import sharp from 'sharp';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
	const i = args.indexOf(name);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const USER = opt('--user', 'alexander');
const MONGO_URL = process.env.MONGO_URL;
if (!MONGO_URL) {
	console.error('MONGO_URL is not set (source .env first).');
	process.exit(1);
}

// ── fuzzy dates ─────────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const day = (y, m, d) => ({ precision: 'day', start: iso(y, m, d), end: iso(y, m, d) });
const month = (y, m) => ({ precision: 'month', start: iso(y, m, 1), end: iso(y, m, lastDay(y, m)) });
const year = (y) => ({ precision: 'year', start: iso(y, 1, 1), end: iso(y, 12, 31) });
const range = (a, b) => ({ precision: 'range', start: a, end: b });
const today = new Date().toISOString().slice(0, 10);

const oid = () => new mongoose.Types.ObjectId();
const base = () => ({ createdBy: USER, demo: true, createdAt: new Date(), updatedAt: new Date(), __v: 0 });

// ── companies ───────────────────────────────────────────────────────────────
const companies = {
	firm: { name: 'Halden & Partner Consulting', aliases: ['H&P'], industry: 'Consulting', location: 'Zürich', website: 'https://example.com', tags: ['employer'], notes: 'My firm. Cyber, cloud and strategy practices.' },
	sbb: { name: 'SBB', aliases: ['Schweizerische Bundesbahnen', 'CFF', 'FFS'], industry: 'Transport', location: 'Bern', website: 'https://www.sbb.ch', tags: ['client', 'public-sector'] },
	swisscom: { name: 'Swisscom', industry: 'Telecommunications', location: 'Ittigen', website: 'https://www.swisscom.ch', tags: ['client'] },
	ubs: { name: 'UBS', industry: 'Banking', location: 'Zürich', website: 'https://www.ubs.com', tags: ['client', 'finma'] },
	zurich: { name: 'Zurich Insurance', aliases: ['Zurich Versicherung'], industry: 'Insurance', location: 'Zürich', tags: ['client', 'finma'] },
	ktzh: { name: 'Kanton Zürich', aliases: ['KTZH'], industry: 'Public sector', location: 'Zürich', tags: ['client', 'public-sector'] },
	helvetia: { name: 'Helvetia', industry: 'Insurance', location: 'St. Gallen', tags: ['client'] },
	idfix: { name: 'Identix AG', industry: 'IAM software vendor', location: 'Luzern', tags: ['partner', 'iam'], notes: 'Implementation partner for SailPoint/Saviynt work.' },
	talent: { name: 'Alpine Talent', industry: 'Executive search', location: 'Zürich', tags: ['recruiting'] },
	eth: { name: 'ETH Zürich', industry: 'University', location: 'Zürich', tags: ['academia'] }
};
const companyId = Object.fromEntries(Object.keys(companies).map((k) => [k, oid()]));

// ── logos & covers ──────────────────────────────────────────────────────────
// Invented monogram marks — deliberately not the real brands' logos. Each has
// a shape, a colour and initials; most get a dark-mode variant too, some only
// one (to show the fallback), one none (to show the name alone).
const marks = {
	firm: { initials: 'H&P', shape: 'square', color: '#5E81AC', dark: true, cover: ['#5E81AC', '#88C0D0'] },
	sbb: { initials: 'SB', shape: 'circle', color: '#BF616A', dark: true, cover: ['#BF616A', '#D08770'] },
	swisscom: { initials: 'SC', shape: 'hex', color: '#5E81AC', dark: true, cover: ['#81A1C1', '#B48EAD'] },
	ubs: { initials: 'U', shape: 'diamond', color: '#4C566A', dark: true },
	zurich: { initials: 'Z', shape: 'circle', color: '#5E81AC', dark: false, cover: ['#5E81AC', '#8FBCBB'] },
	ktzh: { initials: 'ZH', shape: 'square', color: '#3B4252', dark: true },
	helvetia: { initials: 'HV', shape: 'hex', color: '#A3BE8C', dark: false },
	idfix: { initials: 'ID', shape: 'diamond', color: '#B48EAD', dark: true },
	eth: { initials: 'E', shape: 'square', color: '#2E3440', dark: true, cover: ['#4C566A', '#81A1C1'] }
	// talent: none
};
const SHAPES = {
	circle: (c) => `<circle cx="128" cy="128" r="120" fill="${c}"/>`,
	square: (c) => `<rect x="8" y="8" width="240" height="240" rx="52" fill="${c}"/>`,
	diamond: (c) => `<rect x="38" y="38" width="180" height="180" rx="28" transform="rotate(45 128 128)" fill="${c}"/>`,
	hex: (c) => `<polygon points="128,6 234,67 234,189 128,250 22,189 22,67" fill="${c}"/>`
};
/** Lighten a #rrggbb colour towards white by `t` (0–1). */
const lighten = (hex, t) =>
	'#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('');
function markSvg({ initials, shape, color }, dark) {
	const fill = dark ? lighten(color, 0.55) : color;
	const ink = dark ? '#2E3440' : '#ECEFF4';
	const size = initials.length > 2 ? 78 : initials.length === 2 ? 100 : 132;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">${SHAPES[shape](fill)}<text x="128" y="128" dy="0.35em" text-anchor="middle" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-weight="700" font-size="${size}" fill="${ink}">${initials.replace('&', '&amp;')}</text></svg>`;
}
function coverSvg([a, b], seed) {
	const circles = Array.from({ length: 7 }, (_, i) => {
		const x = (seed * 97 + i * 263) % 1600;
		const y = (seed * 53 + i * 131) % 500;
		const r = 80 + ((seed + i * 37) % 160);
		return `<circle cx="${x}" cy="${y}" r="${r}" fill="#ECEFF4" opacity="${0.06 + (i % 3) * 0.04}"/>`;
	}).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1600" height="500" fill="url(#g)"/>${circles}</svg>`;
}
const IMAGE_DIR = process.env.IMAGE_DIR;
const mediaDir = () => join(IMAGE_DIR, 'memento', USER.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || '_');
/** Write a webp (and its "thumb") the way the app stores photos; returns the filename. */
async function writeMedia(buf, thumbBuf = buf) {
	const name = `${randomUUID()}.webp`;
	await mkdir(join(mediaDir(), 'thumb'), { recursive: true });
	await writeFile(join(mediaDir(), name), buf);
	await writeFile(join(mediaDir(), 'thumb', name), thumbBuf);
	return name;
}
async function makeMedia(key, i) {
	const mk = marks[key];
	if (!mk || !IMAGE_DIR) return {};
	const icon = await writeMedia(await sharp(Buffer.from(markSvg(mk, false))).webp({ quality: 90 }).toBuffer());
	const iconDark = mk.dark ? await writeMedia(await sharp(Buffer.from(markSvg(mk, true))).webp({ quality: 90 }).toBuffer()) : '';
	let image = '';
	if (mk.cover) {
		const full = await sharp(Buffer.from(coverSvg(mk.cover, i + 3))).webp({ quality: 80 }).toBuffer();
		image = await writeMedia(full, await sharp(full).resize(320, 320, { fit: 'cover' }).webp({ quality: 75 }).toBuffer());
	}
	return { icon, iconDark, image };
}

// ── attributes ──────────────────────────────────────────────────────────────
const attrs = {
	practice: { label: 'Practice', kind: 'select', options: ['Cyber', 'Cloud', 'Strategy', 'Data & AI', 'Operations'] },
	level: { label: 'Career level', kind: 'select', options: ['Consultant', 'Senior Consultant', 'Manager', 'Senior Manager', 'Director', 'Partner'] },
	certs: { label: 'Certifications', kind: 'multiselect', options: ['CISSP', 'CISM', 'AWS SA', 'Azure SA', 'PMP', 'SAFe', 'TOGAF'] },
	dietary: { label: 'Dietary', kind: 'text', options: [] }
};
const attrId = Object.fromEntries(Object.keys(attrs).map((k) => [k, oid()]));
const custom = (o) => Object.entries(o).map(([k, value]) => ({ defId: attrId[k], value }));

// ── projects ────────────────────────────────────────────────────────────────
const projects = {
	sbbIam: { name: 'IAM Transformation', aliases: ['Orion'], client: 'sbb', topics: ['iam', 'sailpoint', 'role-mining'], period: range('2022-06-01', '2024-03-31'), status: 'done', location: 'Bern', me: { involved: true, role: 'Role model workstream lead' }, notes: '18-month programme: SailPoint rollout for 30k identities, role mining, recertification.' },
	sbbPam: { name: 'PAM Assessment', client: 'sbb', topics: ['pam', 'cyberark', 'assessment'], period: month(2025, 2), status: 'done', me: { involved: false, role: '' } },
	ktzhPam: { name: 'PAM Rollout', client: 'ktzh', topics: ['pam', 'cyberark', 'public-tender'], period: range('2023-06-01', '2024-06-30'), status: 'done', location: 'Zürich', me: { involved: true, role: 'QA reviewer' } },
	ubsJml: { name: 'Joiner-Mover-Leaver Redesign', aliases: ['JML 2.0'], client: 'ubs', topics: ['iam', 'jml', 'finma'], period: range('2024-01-01', '2026-06-30'), status: 'active', location: 'Zürich', me: { involved: true, role: 'Engagement manager' }, notes: 'Phase 2 signed July 2024. AI-assisted access reviews are the next pitch.' },
	swisscomZt: { name: 'Zero Trust Reference Architecture', client: 'swisscom', topics: ['zero-trust', 'cloud', 'architecture'], period: range('2025-09-01', '2026-12-31'), status: 'active', me: { involved: false, role: '' } },
	swisscomLz: { name: 'Azure Landing Zone', client: 'swisscom', topics: ['cloud', 'azure'], period: year(2024), status: 'done', me: { involved: false, role: '' } },
	helvetiaIam: { name: 'IAM Maturity Assessment', client: 'helvetia', topics: ['iam', 'saviynt', 'assessment'], period: range('2023-03-01', '2023-04-15'), status: 'done', me: { involved: false, role: '' } },
	zurichCloud: { name: 'Cloud Platform Proposal', client: 'zurich', topics: ['cloud', 'aws'], period: month(2025, 11), status: 'lost', me: { involved: true, role: 'Proposal writer' }, notes: 'Lost on price. Retry for the 2027 budget.' },
	tom: { name: 'Target Operating Model Cyber', client: 'helvetia', topics: ['target-operating-model', 'strategy'], period: year(2026), status: 'proposal', me: { involved: false, role: '' } }
};
const projectId = Object.fromEntries(Object.keys(projects).map((k) => [k, oid()]));
/** key → [projectKey, role, side][] */
const staffing = {
	lena: [['sbbIam', 'Programme lead', 'firm'], ['ubsJml', 'IAM architect', 'firm']],
	jonas: [['sbbIam', 'SailPoint engineer', 'firm'], ['ktzhPam', 'CyberArk lead', 'firm'], ['sbbPam', 'Assessor', 'firm']],
	david: [['sbbIam', 'PMO lead', 'firm']],
	sophie: [['ubsJml', 'Engagement partner', 'firm'], ['ktzhPam', 'Engagement partner', 'firm'], ['zurichCloud', 'Partner', 'firm']],
	aylin: [['ubsJml', 'Data & AI advisor', 'firm']],
	marco: [['swisscomLz', 'Cloud architect', 'firm'], ['swisscomZt', 'Cloud architect', 'firm'], ['zurichCloud', 'Solution lead', 'firm']],
	nina: [['helvetiaIam', 'Assessment lead', 'firm'], ['tom', 'Proposal lead', 'firm']],
	tim: [['tom', 'Analyst', 'firm']],
	elena: [['swisscomLz', 'Senior consultant', 'firm']],
	beat: [['sbbIam', 'Programme sponsor', 'client'], ['sbbPam', 'Sponsor', 'client']],
	claudia: [['sbbIam', 'Product owner', 'client']],
	samuel: [['sbbIam', 'Design authority', 'client'], ['swisscomZt', 'Lead architect', 'client']],
	reto: [['swisscomZt', 'Sponsor', 'client'], ['swisscomLz', 'Sponsor', 'client']],
	hannah: [['ubsJml', 'Sponsor', 'client']],
	sandra: [['ktzhPam', 'Sponsor', 'client']],
	luca: [['helvetiaIam', 'Counterpart', 'client'], ['tom', 'Counterpart', 'client']],
	patrick: [['zurichCloud', 'Decision-maker', 'client']],
	mira: [['sbbIam', 'SailPoint partner', 'partner'], ['helvetiaIam', 'Saviynt partner', 'partner']]
};

// ── contacts ────────────────────────────────────────────────────────────────
const job = (co, role, from = null, to = null) => ({ companyId: companyId[co], role, from, to, ended: !!to });
const look = (o) => ({ ageRange: '', height: '', build: '', hair: '', eyes: '', glasses: '', facialHair: '', recogniseBy: '', ...o });
const email = (v) => ({ kind: 'email', value: v, label: 'work' });
const phone = (v) => ({ kind: 'phone', value: v, label: 'mobile' });

/** key → contact fields (only what differs from the defaults). */
const people = {
	// Colleagues at the firm
	lena: {
		name: { given: 'Lena', family: 'Brunner' }, pronunciation: 'LAY-na',
		employment: [job('firm', 'Senior Manager, Cyber', year(2019))],
		relationshipType: 'colleague', closeness: 5, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'English', 'French'],
		appearance: look({ ageRange: '30s', height: 'tall', hair: 'dark blonde, bob', eyes: 'blue', glasses: 'always', recogniseBy: 'Round tortoiseshell glasses, always a green scarf in winter' }),
		tags: ['iam', 'mentor-figure', 'running'], custom: custom({ practice: 'Cyber', level: 'Senior Manager', certs: ['CISSP', 'CISM'], dietary: 'Vegetarian' }),
		notes: 'Led the SBB IAM programme. Best person to ask about SailPoint and role models. Runs the Zürich marathon every year.',
		met: { date: month(2021, 3), place: 'H&P office Zürich', occasion: 'My first week — onboarding buddy' },
		channels: [email('lena.brunner@example.com'), phone('+41 79 000 11 01')], dates: [{ kind: 'birthday', label: '', month: 5, day: 14, year: null }]
	},
	marco: {
		name: { given: 'Marco', family: 'Rossi' },
		employment: [job('firm', 'Manager, Cloud', year(2020))],
		relationshipType: 'colleague', closeness: 4, location: { city: 'Lugano', country: 'Switzerland' },
		nationality: ['Italian', 'Swiss'], languages: ['Italian', 'German', 'English'],
		appearance: look({ ageRange: '30s', build: 'athletic', hair: 'black, curly', facialHair: 'short beard', recogniseBy: 'Very tall, always cycling gear in the office' }),
		tags: ['cloud', 'azure', 'cycling'], custom: custom({ practice: 'Cloud', level: 'Manager', certs: ['Azure SA', 'AWS SA'] }),
		notes: 'Azure landing zones for Swisscom and Helvetia. Commutes Lugano–Zürich, so meet him Tue–Thu.',
		met: { date: year(2021), place: 'Team offsite, Flims', occasion: 'Cloud practice offsite' }
	},
	sophie: {
		name: { given: 'Sophie', family: 'Lambert' }, pronunciation: 'so-FEE lom-BEAR',
		employment: [job('firm', 'Partner, Cyber & Risk', year(2015))],
		relationshipType: 'mentor', closeness: 4, location: { city: 'Genève', country: 'Switzerland' },
		nationality: ['French'], languages: ['French', 'English', 'German'],
		appearance: look({ ageRange: '50s', hair: 'grey, short', glasses: 'sometimes', recogniseBy: 'Silver hair, red reading glasses on a chain' }),
		tags: ['partner', 'iam', 'finma', 'sponsor'], custom: custom({ practice: 'Cyber', level: 'Partner', certs: ['CISM'] }),
		notes: 'Client lead for UBS and Zurich Insurance. Likes short decks and a clear ask.',
		met: { date: month(2021, 9), place: 'Genève', occasion: 'Partner lunch after UBS pitch' }
	},
	jonas: {
		name: { given: 'Jonas', family: 'Keller' },
		employment: [job('firm', 'Senior Consultant, Cyber', year(2022))],
		relationshipType: 'colleague', closeness: 3, location: { city: 'Bern', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'English'],
		appearance: look({ ageRange: '20s', hair: 'red', recogniseBy: 'Red hair, ever-present hoodie' }),
		tags: ['iam', 'pam', 'cyberark'], custom: custom({ practice: 'Cyber', level: 'Senior Consultant' }),
		notes: 'PAM specialist (CyberArk). Did the Kanton Zürich PAM rollout.',
		met: { date: year(2022), place: 'Bern', occasion: 'SBB project team' }
	},
	aylin: {
		name: { given: 'Aylin', family: 'Demir' },
		employment: [job('firm', 'Director, Data & AI', year(2023)), job('ubs', 'Data Governance Lead', year(2017), year(2023))],
		relationshipType: 'colleague', closeness: 3, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Turkish', 'German'], languages: ['Turkish', 'German', 'English'],
		appearance: look({ ageRange: '40s', hair: 'long, dark brown', recogniseBy: 'Gold hoop earrings, very fast talker' }),
		tags: ['data', 'ai', 'ex-client'], custom: custom({ practice: 'Data & AI', level: 'Director', dietary: 'No pork' }),
		notes: 'Joined from UBS — knows the CDO org there inside out.',
		met: { date: month(2023, 2), place: 'H&P office Zürich', occasion: 'Her welcome apéro' }
	},
	tim: {
		name: { given: 'Tim', family: 'Wagner' },
		employment: [job('firm', 'Consultant, Strategy', year(2024))],
		relationshipType: 'mentee', closeness: 3, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['German'], languages: ['German', 'English', 'Spanish'],
		appearance: look({ ageRange: '20s', height: 'short', recogniseBy: 'Bright sneakers, laptop full of stickers' }),
		tags: ['mentee', 'target-operating-model'], custom: custom({ practice: 'Strategy', level: 'Consultant' }),
		notes: 'My mentee. Wants to move to Cyber. Check in monthly.',
		met: { date: month(2024, 9), place: 'Zürich', occasion: 'Graduate intake' },
		nudge: { enabled: true, intervalDays: 30, snoozedUntil: null }
	},
	nina: {
		name: { given: 'Nina', family: 'Schmid' },
		employment: [job('firm', 'Manager, Cyber', year(2021))],
		relationshipType: 'colleague', closeness: 2, location: { city: 'Basel', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'English'],
		appearance: look({ ageRange: '30s', hair: 'blonde ponytail' }),
		tags: ['iam', 'saviynt', 'insurance'], custom: custom({ practice: 'Cyber', level: 'Manager', certs: ['SAFe'] }),
		notes: 'Ran the Helvetia IAM assessment. Knows Saviynt well.',
		met: { date: year(2023), place: 'Basel', occasion: 'Helvetia proposal' }
	},
	david: {
		name: { given: 'David', family: 'Okafor' },
		employment: [job('firm', 'Senior Manager, Operations', year(2018))],
		relationshipType: 'colleague', closeness: 2, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Nigerian', 'British'], languages: ['English', 'German'],
		appearance: look({ ageRange: '40s', height: 'tall', build: 'heavy', facialHair: 'goatee', recogniseBy: 'Deep voice, bow ties on Fridays' }),
		tags: ['pmo', 'transport'], custom: custom({ practice: 'Operations', level: 'Senior Manager', certs: ['PMP'] }),
		notes: 'PMO lead on SBB. Great at steering committees.',
		met: { date: year(2022), place: 'Bern', occasion: 'SBB kick-off' }
	},
	elena: {
		name: { given: 'Elena', family: 'Petrova' },
		employment: [job('talent', 'Consultant', year(2024)), job('firm', 'Senior Consultant, Cloud', year(2020), year(2024))],
		relationshipType: 'friend', closeness: 3, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Bulgarian'], languages: ['Bulgarian', 'English', 'German'],
		appearance: look({ ageRange: '30s', hair: 'dark, pixie cut' }),
		tags: ['alumni', 'cloud'], notes: 'Left H&P for executive search. Good source for market gossip.',
		met: { date: year(2020), place: 'Zürich', occasion: 'Cloud practice' }
	},

	// Client side
	beat: {
		name: { given: 'Beat', family: 'Zimmermann' },
		employment: [job('sbb', 'Head of Identity & Access Management', year(2019))],
		relationshipType: 'client', closeness: 4, location: { city: 'Bern', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'French'],
		appearance: look({ ageRange: '50s', build: 'slim', hair: 'bald', glasses: 'always', recogniseBy: 'Bald, rimless glasses, SBB lanyard' }),
		tags: ['iam', 'decision-maker', 'hiking'], notes: 'Programme sponsor for SBB IAM. Hates surprises — pre-wire everything. Hikes in the Bernese Oberland.',
		met: { date: month(2022, 4), place: 'SBB Wylerpark, Bern', occasion: 'IAM RFP orals' }, introducedBy: 'sophie'
	},
	claudia: {
		name: { given: 'Claudia', family: 'Meier' },
		employment: [job('sbb', 'IAM Product Owner', year(2021))],
		relationshipType: 'client', closeness: 3, location: { city: 'Bern', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German'],
		appearance: look({ ageRange: '30s', hair: 'brown, braid', recogniseBy: 'Always knitting in long meetings' }),
		tags: ['iam', 'product-owner'], met: { date: month(2022, 6), place: 'Bern', occasion: 'SBB IAM kick-off' }
	},
	reto: {
		name: { given: 'Reto', family: 'Fischer' },
		employment: [job('swisscom', 'CISO Office, Head of Architecture', year(2020))],
		relationshipType: 'client', closeness: 3, location: { city: 'Ittigen', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'English'],
		appearance: look({ ageRange: '40s', build: 'athletic', recogniseBy: 'Trail runner, Garmin watch, always in a Patagonia vest' }),
		tags: ['cloud', 'zero-trust'], notes: 'Pushes Zero Trust. Wants a reference architecture by Q1.',
		met: { date: day(2023, 9, 12), place: 'Swiss Cyber Security Days', occasion: 'Panel on Zero Trust' }
	},
	hannah: {
		name: { given: 'Hannah', family: 'Weber' },
		employment: [job('ubs', 'Managing Director, Group Identity', year(2018))],
		relationshipType: 'client', closeness: 2, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['German'], languages: ['German', 'English'],
		appearance: look({ ageRange: '50s', hair: 'grey bob', recogniseBy: 'Pearl earrings, speaks very quietly' }),
		tags: ['iam', 'finma', 'decision-maker'], notes: 'Owns the UBS joiner-mover-leaver redesign. Aylin used to report into her peer.',
		met: { date: month(2024, 1), place: 'UBS Europaallee', occasion: 'Steering committee' }, introducedBy: 'aylin'
	},
	patrick: {
		name: { given: 'Patrick', family: 'Huber' },
		employment: [job('zurich', 'Head of Cloud Platform', year(2021))],
		relationshipType: 'client', closeness: 2, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Austrian'], languages: ['German', 'English'],
		appearance: look({ ageRange: '40s', facialHair: 'moustache', recogniseBy: 'Handlebar moustache' }),
		tags: ['cloud', 'aws'], met: { date: year(2024), place: 'Zürich', occasion: 'AWS Summit' }
	},
	sandra: {
		name: { given: 'Sandra', family: 'Graf' },
		employment: [job('ktzh', 'Leiterin Informationssicherheit', year(2020))],
		relationshipType: 'client', closeness: 3, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German'],
		appearance: look({ ageRange: '40s', hair: 'red curls', recogniseBy: 'Red curly hair, cycles to every meeting' }),
		tags: ['public-sector', 'pam', 'iam'], notes: 'PAM rollout sponsor. Procurement is strict (WTO tender rules).',
		met: { date: month(2023, 5), place: 'Walcheturm, Zürich', occasion: 'PAM tender kick-off' }
	},
	luca: {
		name: { given: 'Luca', family: 'Bianchi' },
		employment: [job('helvetia', 'IT Security Manager', year(2022))],
		relationshipType: 'client', closeness: 1, location: { city: 'St. Gallen', country: 'Switzerland' },
		nationality: ['Italian'], languages: ['Italian', 'German'],
		appearance: look({ ageRange: '30s' }), tags: ['iam', 'insurance'],
		met: { date: year(2023), place: 'St. Gallen', occasion: 'IAM assessment interviews' }, status: 'dormant'
	},

	// Partners, recruiters, others
	mira: {
		name: { given: 'Mira', family: 'Hofstetter' },
		employment: [job('idfix', 'Alliance Manager', year(2021))],
		relationshipType: 'partner', closeness: 2, location: { city: 'Luzern', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'English'],
		appearance: look({ ageRange: '30s', glasses: 'always' }), tags: ['iam', 'sailpoint', 'vendor'],
		met: { date: month(2022, 11), place: 'Identiverse Europe', occasion: 'Booth chat' }
	},
	thomas: {
		name: { given: 'Thomas', family: 'Lindqvist' }, aliases: ['Tom'],
		employment: [job('talent', 'Partner', year(2016))],
		relationshipType: 'recruiter', closeness: 1, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Swedish'], languages: ['Swedish', 'English', 'German'],
		appearance: look({ ageRange: '50s', height: 'tall', hair: 'white, swept back' }), tags: ['recruiter'],
		notes: 'Calls twice a year about Director roles. Polite no for now.',
		met: { date: year(2023), place: 'Phone', occasion: 'Cold call' }, nudge: { enabled: false, intervalDays: null, snoozedUntil: null }
	},
	anja: {
		name: { given: 'Anja', family: 'Roth' }, pronunciation: 'AHN-ya',
		employment: [job('eth', 'Professor of Information Security', year(2017))],
		relationshipType: 'other', closeness: 2, location: { city: 'Zürich', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'English'],
		appearance: look({ ageRange: '40s', recogniseBy: 'Always in black, big silver rings' }), tags: ['academia', 'guest-lecture'],
		notes: 'Invited me to guest-lecture on IAM in practice.',
		met: { date: day(2025, 3, 6), place: 'ETH Zentrum', occasion: 'Security colloquium' }
	},
	samuel: {
		name: { given: 'Samuel', family: 'Eggli' },
		employment: [job('sbb', 'Enterprise Architect', year(2015), year(2025)), job('swisscom', 'Lead Architect', month(2025, 4))],
		relationshipType: 'client', closeness: 2, location: { city: 'Bern', country: 'Switzerland' },
		nationality: ['Swiss'], languages: ['German', 'French', 'English'],
		appearance: look({ ageRange: '40s', glasses: 'always', recogniseBy: 'Draws architecture diagrams on napkins' }),
		tags: ['architecture', 'iam'], notes: 'Moved SBB → Swisscom in spring 2025. Warm intro into Reto\'s team.',
		met: { date: year(2022), place: 'Bern', occasion: 'SBB IAM design authority' }
	}
};

// Placeholders: people I know of (for the org charts) but haven't met.
const stubs = {
	petra: { name: { given: 'Petra', family: 'Keller' }, employment: [job('sbb', 'CIO')] },
	marc: { name: { given: 'Marc', family: 'Dubois' }, employment: [job('sbb', 'CISO')] },
	gerber: { name: { given: 'Thomas', family: 'Gerber' }, employment: [job('ubs', 'Group CIO')] },
	frei: { name: { given: 'Andrea', family: 'Frei' }, employment: [job('swisscom', 'CTO')] },
	kunz: { name: { given: 'Stefan', family: 'Kunz' }, employment: [job('sbb', 'IAM Engineer')] }
};
for (const [k, v] of Object.entries(stubs)) people[k] = { ...v, stub: true, nudge: { enabled: false, intervalDays: null, snoozedUntil: null } };

// Connections (stored once, shown on both people) and dates coming up soon.
const links = {
	marco: [['lena', 'works_with', 'Shared the Swisscom bid']],
	aylin: [['hannah', 'works_with', 'Former colleagues at UBS']],
	elena: [['thomas', 'works_with', 'Same search firm']],
	beat: [['samuel', 'friend', 'Hike together']]
};
const soon = (days) => {
	const d = new Date(Date.now() + days * 86_400_000);
	return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};
const extraDates = {
	tim: [{ kind: 'birthday', label: '', ...soon(9), year: 1999 }],
	reto: [{ kind: 'birthday', label: '', ...soon(22), year: 1979 }],
	hannah: [{ kind: 'anniversary', label: '10 years at UBS', ...soon(3), year: 2016 }]
};

/** Reporting lines in each person's current job: key → [reportsTo, level, dotted lines]. */
const lines = {
	// SBB
	petra: [null, 'exec'],
	beat: ['petra', 'head', ['marc']],
	marc: ['petra', 'head'],
	claudia: ['beat', 'manager'],
	kunz: ['beat', 'specialist'],
	// UBS
	gerber: [null, 'exec'],
	hannah: ['gerber', 'head'],
	// Swisscom
	frei: [null, 'exec'],
	reto: ['frei', 'head'],
	samuel: ['reto', 'manager'],
	// My firm
	sophie: [null, 'exec'],
	aylin: ['sophie', 'director'],
	david: ['sophie', 'director'],
	lena: ['sophie', 'manager'],
	marco: ['sophie', 'manager', ['lena']],
	nina: ['lena', 'manager'],
	jonas: ['lena', 'specialist'],
	tim: ['lena', 'specialist']
};

const personKeys = Object.keys(people);
const contactId = Object.fromEntries(personKeys.map((k) => [k, oid()]));

// ── events ──────────────────────────────────────────────────────────────────
const ev = (title, type, date, who, extra = {}) => ({ title, type, date, who, ...extra });
// Which project an event belongs to, by title.
const eventProject = {
	'SBB IAM RFP orals': 'sbbIam', 'SBB IAM kick-off': 'sbbIam', 'SBB IAM steering committee Q4': 'sbbIam', 'Role model go-live': 'sbbIam',
	'David: SBB programme close-out': 'sbbIam', 'Kanton Zürich PAM tender won': 'ktzhPam', 'PAM rollout lessons learned': 'ktzhPam',
	'Zero Trust reference architecture workshop': 'swisscomZt', 'Swisscom landing zone review': 'swisscomZt', 'UBS JML redesign steerco': 'ubsJml',
	'UBS JML phase 2 signed': 'ubsJml', 'Helvetia IAM assessment': 'helvetiaIam', 'Zurich cloud platform proposal': 'zurichCloud'
};
const events = [
	ev('SBB IAM RFP orals', 'meeting', day(2022, 4, 21), ['beat', 'sophie', 'lena'], { company: 'sbb', location: 'Bern', tags: ['sbb-iam', 'pitch'], description: 'Won it. Beat asked hard questions on role mining.' }),
	ev('SBB IAM kick-off', 'milestone', day(2022, 6, 13), ['beat', 'claudia', 'lena', 'david', 'jonas', 'samuel'], { company: 'sbb', location: 'SBB Wylerpark, Bern', tags: ['sbb-iam'] }),
	ev('SBB IAM steering committee Q4', 'meeting', day(2022, 11, 30), ['beat', 'david', 'lena'], { company: 'sbb', tags: ['sbb-iam', 'steerco'] }),
	ev('Identiverse Europe', 'conference', range('2022-11-15', '2022-11-17'), ['mira'], { location: 'Barcelona', tags: ['iam'] }),
	ev('Role model go-live', 'milestone', month(2023, 6), ['claudia', 'lena', 'jonas'], { company: 'sbb', tags: ['sbb-iam'] }),
	ev('Fondue with the SBB team', 'meal', day(2023, 12, 14), ['beat', 'claudia', 'lena', 'david'], { location: 'Restaurant Harmonie, Bern', description: 'Beat brought his kids\' Christmas cookies. Mentioned he is retiring around 2028.' }),
	ev('Kanton Zürich PAM tender won', 'deal', month(2023, 5), ['sandra', 'jonas', 'sophie'], { company: 'ktzh', tags: ['pam'] }),
	ev('PAM rollout lessons learned', 'meeting', day(2024, 6, 20), ['sandra', 'jonas'], { company: 'ktzh', tags: ['pam'] }),
	ev('Swiss Cyber Security Days panel', 'conference', day(2023, 9, 12), ['reto'], { location: 'Fribourg', tags: ['zero-trust'] }),
	ev('Zero Trust reference architecture workshop', 'meeting', day(2025, 10, 8), ['reto', 'marco', 'samuel'], { company: 'swisscom', location: 'Ittigen', tags: ['zero-trust', 'cloud'] }),
	ev('Swisscom landing zone review', 'call', day(2026, 9, 22), ['reto', 'marco'], { company: 'swisscom', tags: ['cloud', 'azure'] }),
	ev('UBS JML redesign steerco', 'meeting', day(2024, 1, 25), ['hannah', 'aylin', 'sophie'], { company: 'ubs', location: 'UBS Europaallee', tags: ['ubs-jml', 'steerco'] }),
	ev('UBS JML phase 2 signed', 'deal', month(2024, 7), ['hannah', 'sophie'], { company: 'ubs', tags: ['ubs-jml'] }),
	ev('Coffee with Hannah', 'meal', day(2025, 2, 11), ['hannah'], { location: 'Sprüngli Paradeplatz', description: 'Interested in AI-assisted access reviews. Follow up with Aylin.' }),
	ev('Helvetia IAM assessment', 'meeting', range('2023-03-01', '2023-04-15'), ['luca', 'nina'], { company: 'helvetia', location: 'St. Gallen', tags: ['iam', 'assessment'] }),
	ev('AWS Summit Zürich', 'conference', day(2024, 5, 2), ['patrick', 'marco'], { location: 'Messe Zürich', tags: ['aws'] }),
	ev('Zurich cloud platform proposal', 'meeting', month(2025, 11), ['patrick', 'marco', 'sophie'], { company: 'zurich', tags: ['cloud', 'pitch'], description: 'Lost on price. Patrick said to try again for the 2027 budget.' }),
	ev('Onboarding buddy week', 'milestone', month(2021, 3), ['lena'], { company: 'firm' }),
	ev('Zürich marathon — cheered for Lena', 'other', day(2025, 4, 27), ['lena'], { location: 'Zürich' }),
	ev('Lena: promotion to Senior Manager', 'milestone', month(2024, 7), ['lena'], { company: 'firm', description: 'Sent flowers.' }),
	ev('Birthday gift for Lena', 'gift', day(2026, 5, 14), ['lena'], { description: 'Running socks + Sprüngli truffles.' }),
	ev('Cloud practice offsite', 'conference', range('2021-09-08', '2021-09-10'), ['marco', 'elena'], { location: 'Flims' }),
	ev('Mentoring check-in', 'call', day(2026, 10, 2), ['tim'], { description: 'Wants to shadow on a Cyber project. Asked Lena.' }),
	ev('Mentoring lunch', 'meal', day(2026, 6, 18), ['tim'], { location: 'Hiltl' }),
	ev('Aylin welcome apéro', 'meal', day(2023, 2, 9), ['aylin', 'sophie', 'lena'], { company: 'firm' }),
	ev('Intro: Aylin → Hannah', 'favour', month(2024, 1), ['aylin', 'hannah'], { description: 'Aylin introduced me to Hannah at UBS.' }),
	ev('Saviynt deep-dive with Nina', 'call', day(2025, 8, 19), ['nina'], { tags: ['saviynt'] }),
	ev('Recruiter call: Director role', 'call', day(2025, 6, 3), ['thomas']),
	ev('Drinks with Elena', 'meal', day(2026, 3, 27), ['elena'], { location: 'Frau Gerolds Garten' }),
	ev('Guest lecture: IAM in practice', 'other', day(2025, 11, 20), ['anja'], { company: 'eth', location: 'ETH Zentrum, HG F 3' }),
	ev('Samuel moves to Swisscom', 'milestone', month(2025, 4), ['samuel'], { company: 'swisscom' }),
	ev('IAM partnership review', 'meeting', day(2024, 9, 10), ['mira', 'lena'], { company: 'idfix', location: 'Luzern', tags: ['sailpoint'] }),
	ev('David: SBB programme close-out', 'milestone', month(2024, 3), ['david', 'beat'], { company: 'sbb', tags: ['sbb-iam'] }),
	ev('Christmas apéro', 'meal', day(2026, 12, 17), ['lena', 'marco', 'jonas', 'tim', 'sophie'], { company: 'firm', location: 'Zürich', description: 'Upcoming.' })
];

// ── write ───────────────────────────────────────────────────────────────────
await mongoose.connect(MONGO_URL);
const db = mongoose.connection.db;
const cols = ['mementoevents', 'mementocontacts', 'mementoprojects', 'mementocompanies', 'mementoattributedefs', 'mementonewsitems', 'mementoreports'];

// Delete the previous demo companies' picture files first.
if (IMAGE_DIR) {
	const old = await db.collection('mementocompanies').find({ createdBy: USER, demo: true }).toArray();
	const oldEvents = await db.collection('mementoevents').find({ createdBy: USER, demo: true }).toArray();
	const eventFiles = oldEvents.flatMap((e) => (e.photos ?? []).map((ph) => ph.file));
	const files = [...old.flatMap((c) => [c.image, c.icon, c.iconDark]), ...eventFiles].filter(Boolean);
	await Promise.all(files.flatMap((f) => [unlink(join(mediaDir(), f)).catch(() => {}), unlink(join(mediaDir(), 'thumb', f)).catch(() => {})]));
	if (files.length) console.log(`Removed ${files.length} demo pictures.`);
}

let removed = 0;
for (const c of cols) removed += (await db.collection(c).deleteMany({ createdBy: USER, demo: true })).deletedCount;
console.log(`Removed ${removed} previous demo documents for ${USER}.`);

if (flag('--remove')) {
	await mongoose.disconnect();
	process.exit(0);
}

if (!IMAGE_DIR) console.warn('IMAGE_DIR is not set: companies get no demo logos.');
const media = {};
let mi = 0;
for (const k of Object.keys(companies)) media[k] = await makeMedia(k, mi++);
await db.collection('mementocompanies').insertMany(
	Object.entries(companies).map(([k, c]) => ({
		_id: companyId[k], ...base(), aliases: [], website: '', industry: '', location: '', notes: '', tags: [],
		image: '', icon: '', iconDark: '', ...c, ...media[k]
	}))
);
await db.collection('mementoprojects').insertMany(
	Object.entries(projects).map(([k, { client, ...p }]) => ({
		_id: projectId[k], ...base(), aliases: [], location: '', notes: '', ...p, clientId: client ? companyId[client] : null
	}))
);
await db.collection('mementoattributedefs').insertMany(Object.entries(attrs).map(([k, a]) => ({ _id: attrId[k], ...base(), ...a })));

// Last contact = latest past event end, clipped to today (as the app computes it).
const lastContact = {};
for (const e of events) {
	if (e.date.start > today) continue;
	const d = e.date.end < today ? e.date.end : today;
	for (const k of e.who) if (!lastContact[k] || lastContact[k] < d) lastContact[k] = d;
}

await db.collection('mementocontacts').insertMany(
	personKeys.map((k) => {
		const { introducedBy, met = {}, name, ...p } = people[k];
		return {
			_id: contactId[k], ...base(),
			name: { given: '', family: '', display: '', ...name },
			aliases: [], pronunciation: '', photos: [], employment: [], channels: [], linkedinUrl: '',
			relationshipType: '', closeness: null, status: 'active', location: { city: '', country: '' },
			nationality: [], languages: [], appearance: look({}), custom: [], tags: [], notes: '', dates: [],
			nudge: { enabled: true, intervalDays: null, snoozedUntil: null }, archived: false, stub: false,
			...p,
			met: { date: null, place: '', occasion: '', ...met, introducedBy: introducedBy ? contactId[introducedBy] : null },
			projects: (staffing[k] ?? []).map(([pk, role, side]) => ({ projectId: projectId[pk], role, side })),
			// The line goes on the current job (the first one not ended).
			employment: (p.employment ?? []).map((e, i, all) => {
				const current = !e.ended && all.findIndex((x) => !x.ended) === i;
				const [to, level, dotted] = (current && lines[k]) || [null, '', []];
				return { ...e, reportsTo: to ? contactId[to] : null, dottedTo: (dotted ?? []).map((d) => contactId[d]), level: level ?? '' };
			}),
			links: (links[k] ?? []).map(([other, kind, note]) => ({ contactId: contactId[other], kind, note })),
			dates: [...(p.dates ?? []), ...(extraDates[k] ?? [])],
			lastContactAt: lastContact[k] ?? null
		};
	})
);

// A few event photos (abstract stand-ins), to show the gallery.
const eventPhotos = {};
for (const [i, title] of ['Fondue with the SBB team', 'Christmas apéro'].entries()) {
	const pics = [];
	for (const [j, colors] of [['#D08770', '#EBCB8B'], ['#5E81AC', '#B48EAD']].entries()) {
		const full = await sharp(Buffer.from(coverSvg(colors, 11 + i * 7 + j))).resize(1200, 800, { fit: 'cover' }).webp({ quality: 80 }).toBuffer();
		const small = await sharp(full).resize(320, 320, { fit: 'cover' }).webp({ quality: 75 }).toBuffer();
		pics.push({ file: await writeMedia(full, small), caption: '' });
	}
	eventPhotos[title] = pics;
}

await db.collection('mementoevents').insertMany(
	events.map(({ who, company, ...e }) => ({
		_id: oid(), ...base(), description: '', location: '', tags: [], ...e,
		companyId: company ? companyId[company] : null,
		projectId: eventProject[e.title] ? projectId[eventProject[e.title]] : null,
		photos: IMAGE_DIR ? (eventPhotos[e.title] ?? []) : [],
		contactIds: who.map((k) => contactId[k])
	}))
);

// News from client research (what a nightly run would have kept).
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const news = [
	{ co: 'ubs', url: 'https://example.com/demo-news/ubs-ciso', title: 'UBS beruft Hannah Weber in die Konzernleitung IT', source: 'finews.ch', publishedAt: daysAgo(1), category: 'leadership', relevance: 0.9,
	  summary: 'UBS ernennt Hannah Weber per 1. Februar zur Group Chief Information Security Officer. Sie verantwortet damit auch das laufende IAM-Programm.',
	  mentioned: ['hannah'], points: [['hannah', 'Gratuliere zur neuen Rolle — verschiebt die Konzernleitungsfunktion die Prioritäten im JML-Programm?']] },
	{ co: 'ubs', url: 'https://example.com/demo-news/ubs-finma', title: 'FINMA verschärft Vorgaben zu Zugriffsrezertifizierungen', source: 'nzz.ch', publishedAt: daysAgo(4), category: 'regulatory', relevance: 0.7,
	  summary: 'Die FINMA verlangt von Grossbanken häufigere Rezertifizierungen privilegierter Zugriffe. Die Übergangsfrist endet 2027.',
	  mentioned: [], points: [['hannah', 'Wie trifft euch die neue FINMA-Frist für privilegierte Zugriffe — passt das zum JML-Zeitplan?']] },
	{ co: 'swisscom', url: 'https://example.com/demo-news/swisscom-tender', title: 'Swisscom schreibt Zero-Trust-Plattform öffentlich aus', source: 'inside-it.ch', publishedAt: daysAgo(2), category: 'deal', relevance: 0.8,
	  summary: 'Swisscom sucht einen Partner für den Aufbau einer Zero-Trust-Plattform für interne Anwendungen. Die Eingabefrist läuft bis Ende Januar.',
	  mentioned: ['reto'], points: [['reto', 'Ich habe von der Zero-Trust-Ausschreibung gelesen — ist das die Fortsetzung der Referenzarchitektur?'], ['samuel', 'Baut die Ausschreibung auf eurer Referenzarchitektur auf?']] },
	{ co: 'helvetia', url: 'https://example.com/demo-news/helvetia-results', title: 'Helvetia steigert Halbjahresgewinn und kündigt Effizienzprogramm an', source: 'cash.ch', publishedAt: daysAgo(6), category: 'results', relevance: 0.55,
	  summary: 'Helvetia meldet einen höheren Halbjahresgewinn. Ein Effizienzprogramm soll bis 2027 die IT-Kosten um zehn Prozent senken.',
	  mentioned: [], points: [['luca', 'Betrifft das neue Effizienzprogramm auch die IAM-Roadmap?']], status: 'seen' }
];
await db.collection('mementonewsitems').insertMany(
	news.map((n) => ({
		_id: oid(), ...base(), companyId: companyId[n.co], url: n.url, title: n.title, source: n.source, publishedAt: n.publishedAt,
		lang: 'de', summary: n.summary, category: n.category, relevance: n.relevance, status: n.status ?? 'new',
		mentionedContactIds: n.mentioned.map((k) => contactId[k]),
		talkingPoints: n.points.map(([k, text]) => ({ contactId: contactId[k], text }))
	}))
);

// Reports: one read (what the model would have kept, with pages) and one found, waiting for "read it".
const fact = (kind, page, o) => ({ kind, page, text: '', label: '', value: '', change: '', name: '', role: '', contactId: null, ...o });
await db.collection('mementoreports').insertMany([
	{
		_id: oid(), ...base(), companyId: companyId.ubs, kind: 'annual', year: 2025, title: 'UBS Geschäftsbericht 2025',
		url: 'https://example.com/demo-reports/ubs-geschaeftsbericht-2025.pdf', file: '', status: 'ready', lang: 'de', pages: 412,
		progress: { done: 14, total: 14 }, readAt: new Date(), problems: [],
		summary: 'UBS schliesst die Integration der Credit Suisse weitgehend ab und steigert den Betriebsertrag um 6 Prozent. Die Gruppe will ihre Technologie-Landschaft bis 2027 halbieren und setzt dabei auf Cloud und ein gruppenweites Zugriffsmanagement. Für 2026 erwartet sie moderates Wachstum und weitere Kosteneinsparungen.',
		facts: [
			fact('figure', 6, { label: 'Betriebsertrag', value: 'USD 48,2 Mrd.', change: '+6 %' }),
			fact('figure', 6, { label: 'Reingewinn', value: 'USD 6,1 Mrd.', change: '+18 %' }),
			fact('figure', 6, { label: 'Kostenreduktion', value: 'USD 10,8 Mrd.', change: 'kumuliert' }),
			fact('figure', 7, { label: 'Mitarbeitende', value: '104 400', change: '−7 %' }),
			fact('strategy', 14, { text: 'Bis 2027 sollen 70 Prozent der Anwendungen in der Cloud laufen und die Zahl der Applikationen halbiert werden.' }),
			fact('strategy', 15, { text: 'Die Integration der Credit Suisse soll 2026 mit der Migration der Schweizer Kundenkonten abgeschlossen werden.' }),
			fact('relevant', 48, { text: 'Ein gruppenweites Programm für Identity & Access Management vereinheitlicht die Zugriffsverwaltung bis Ende 2026.' }),
			fact('relevant', 49, { text: 'Privilegierte Zugriffe werden neu quartalsweise rezertifiziert, als Antwort auf verschärfte FINMA-Vorgaben.' }),
			fact('outlook', 22, { text: 'Für 2026 erwartet UBS ein moderates Wachstum der verwalteten Vermögen und weitere Einsparungen von USD 2,5 Mrd.' }),
			fact('risk', 131, { text: 'Als wesentliche Risiken nennt die Gruppe Cyberangriffe, höhere Kapitalanforderungen und Verzögerungen bei der Integration.' }),
			fact('leadership', 201, { name: 'Thomas Gerber', role: 'Group Chief Information Officer', contactId: contactId.gerber }),
			fact('leadership', 201, { name: 'Sergio Ermotti', role: 'Group Chief Executive Officer' }),
			fact('leadership', 88, { name: 'Hannah Weber', role: '', contactId: contactId.hannah })
		],
		talkingPoints: [
			{ contactId: contactId.gerber, text: 'Applikationen bis 2027 halbieren ist ambitioniert — wo steht ihr bei der Stilllegung der Credit-Suisse-Systeme?' },
			{ contactId: contactId.hannah, text: 'Der Bericht nennt das IAM-Programm explizit bis Ende 2026 — hilft euch die Sichtbarkeit beim Budget für die Rezertifizierung?' }
		]
	},
	{
		_id: oid(), ...base(), companyId: companyId.swisscom, kind: 'annual', year: 2025, title: 'Swisscom Geschäftsbericht 2025',
		url: 'https://example.com/demo-reports/swisscom-geschaeftsbericht-2025.pdf', file: '', status: 'suggested', lang: '', pages: 0,
		progress: { done: 0, total: 0 }, summary: '', facts: [], talkingPoints: [], problems: []
	}
]);

console.log(
	`Seeded ${USER}: ${Object.keys(companies).length} companies, ${Object.keys(projects).length} projects, ${personKeys.length} contacts, ${events.length} events, ${Object.keys(attrs).length} attributes.`
);
await mongoose.disconnect();
