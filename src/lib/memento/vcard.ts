/**
 * vCard in and out. Export writes vCard 3.0 (what phones, Outlook and macOS
 * read best); import reads 2.1 / 3.0 / 4.0, including the quoted-printable
 * values older phones still produce. Photos are left out both ways.
 */
import { contactName, currentJobs, type CompanyDTO, type ContactDTO, type ContactInput } from './types';

// ------------------------------------------------------------------ writing

const escVal = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

/** Fold to 75 octets per line, continuation lines starting with a space (RFC 6350 §3.2). */
function fold(line: string): string {
	const bytes = new TextEncoder().encode(line);
	if (bytes.length <= 75) return line;
	const out: string[] = [];
	let cur = '';
	let len = 0;
	for (const ch of line) {
		const n = new TextEncoder().encode(ch).length;
		if (len + n > (out.length ? 74 : 75)) {
			out.push(cur);
			cur = '';
			len = 0;
		}
		cur += ch;
		len += n;
	}
	out.push(cur);
	return out.join('\r\n ');
}

const pad = (n: number) => String(n).padStart(2, '0');

export function contactToVCard(c: ContactDTO, companyById: Map<string, CompanyDTO>): string {
	const lines: string[] = ['BEGIN:VCARD', 'VERSION:3.0'];
	const add = (l: string) => lines.push(fold(l));
	add(`N:${escVal(c.name.family)};${escVal(c.name.given)};;;`);
	add(`FN:${escVal(contactName(c) || '?')}`);
	if (c.aliases.length) add(`NICKNAME:${c.aliases.map(escVal).join(',')}`);
	const job = currentJobs(c)[0];
	if (job) {
		const co = companyById.get(job.companyId);
		if (co) add(`ORG:${escVal(co.name)}`);
		if (job.role) add(`TITLE:${escVal(job.role)}`);
	}
	for (const ch of c.channels) {
		const label = ch.label ? `;TYPE=${escVal(ch.label).replace(/[^\w-]/g, '').toUpperCase() || 'OTHER'}` : '';
		if (ch.kind === 'email') add(`EMAIL;TYPE=INTERNET${label}:${escVal(ch.value)}`);
		else if (ch.kind === 'phone') add(`TEL${label || ';TYPE=CELL'}:${escVal(ch.value)}`);
		else if (ch.kind === 'url') add(`URL:${escVal(ch.value)}`);
		else if (ch.kind === 'address') add(`ADR${label}:;;${escVal(ch.value)};;;;`);
	}
	if (c.linkedinUrl) add(`URL;TYPE=LinkedIn:${escVal(c.linkedinUrl)}`);
	const bday = c.dates.find((d) => d.kind === 'birthday');
	if (bday) add(`BDAY:${bday.year ? `${bday.year}-${pad(bday.month)}-${pad(bday.day)}` : `--${pad(bday.month)}${pad(bday.day)}`}`);
	const anniv = c.dates.find((d) => d.kind === 'anniversary' && d.year);
	if (anniv) add(`X-ANNIVERSARY:${anniv.year}-${pad(anniv.month)}-${pad(anniv.day)}`);
	if (c.tags.length) add(`CATEGORIES:${c.tags.map(escVal).join(',')}`);
	const city = [c.location.city, c.location.country].filter(Boolean);
	if (city.length && !c.channels.some((ch) => ch.kind === 'address')) add(`ADR;TYPE=WORK:;;;${escVal(c.location.city)};;;${escVal(c.location.country)}`);
	if (c.notes.trim()) add(`NOTE:${escVal(c.notes)}`);
	add(`UID:memento-${c._id}`);
	lines.push('END:VCARD');
	return lines.join('\r\n');
}

export function contactsToVCards(contacts: ContactDTO[], companies: CompanyDTO[]): string {
	const byId = new Map(companies.map((c) => [c._id, c]));
	return contacts.map((c) => contactToVCard(c, byId)).join('\r\n') + '\r\n';
}

// ------------------------------------------------------------------ reading

interface Prop {
	name: string;
	params: Record<string, string>;
	types: string[];
	value: string;
}

/** Undo vCard escaping in one component. */
const unesc = (s: string) => s.replace(/\\([\\,;nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

/** Split on an unescaped separator. */
function splitEsc(s: string, sep: string): string[] {
	const out: string[] = [];
	let cur = '';
	for (let i = 0; i < s.length; i++) {
		if (s[i] === '\\' && i + 1 < s.length) {
			cur += s[i] + s[i + 1];
			i++;
		} else if (s[i] === sep) {
			out.push(cur);
			cur = '';
		} else cur += s[i];
	}
	out.push(cur);
	return out;
}

function decodeQP(s: string, charset: string): string {
	const bytes: number[] = [];
	for (let i = 0; i < s.length; i++) {
		if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
			bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
			i += 2;
		} else bytes.push(s.charCodeAt(i) & 0xff);
	}
	try {
		return new TextDecoder(charset || 'utf-8').decode(new Uint8Array(bytes));
	} catch {
		return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
	}
}

/** Unfold continuation lines; quoted-printable soft breaks (`=` at line end) join too. */
function unfold(text: string): string[] {
	const raw = text.replace(/\r\n?/g, '\n').split('\n');
	const lines: string[] = [];
	for (const line of raw) {
		const prev = lines.length ? lines[lines.length - 1] : null;
		if (prev !== null && (line.startsWith(' ') || line.startsWith('\t'))) lines[lines.length - 1] = prev + line.slice(1);
		else if (prev !== null && /ENCODING=QUOTED-PRINTABLE/i.test(prev) && prev.endsWith('=')) lines[lines.length - 1] = prev.slice(0, -1) + line;
		else lines.push(line);
	}
	return lines;
}

function parseLine(line: string): Prop | null {
	// NAME(;PARAM)*:VALUE — the first colon outside a quoted parameter value.
	let i = 0;
	let quoted = false;
	for (; i < line.length; i++) {
		if (line[i] === '"') quoted = !quoted;
		else if (line[i] === ':' && !quoted) break;
	}
	if (i >= line.length) return null;
	const [rawName, ...rawParams] = line.slice(0, i).split(';');
	const name = rawName.replace(/^[^.]+\./, '').toUpperCase(); // drop "item1." groups
	const params: Record<string, string> = {};
	const types: string[] = [];
	for (const p of rawParams) {
		const eq = p.indexOf('=');
		const k = (eq < 0 ? 'TYPE' : p.slice(0, eq)).toUpperCase();
		const v = (eq < 0 ? p : p.slice(eq + 1)).replace(/^"|"$/g, '');
		if (k === 'TYPE') types.push(...v.split(',').map((x) => x.toLowerCase()));
		else params[k] = v;
	}
	let value = line.slice(i + 1);
	if ((params.ENCODING ?? '').toUpperCase() === 'QUOTED-PRINTABLE') value = decodeQP(value, params.CHARSET ?? 'utf-8');
	return { name, params, types, value };
}

/** One parsed card, shaped as a contact form input plus a few keys for matching. */
export interface ParsedCard {
	input: ContactInput;
	name: string;
	emails: string[];
}

const LINKEDIN = /linkedin\.com\/in\//i;

function bday(v: string): { month: number; day: number; year: number | null } | null {
	const s = v.trim();
	let mt = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(s);
	if (mt) return { year: +mt[1], month: +mt[2], day: +mt[3] };
	mt = /^--(\d{2})-?(\d{2})/.exec(s);
	if (mt) return { year: null, month: +mt[1], day: +mt[2] };
	return null;
}

export function parseVCards(text: string, base: () => ContactInput): ParsedCard[] {
	const cards: Prop[][] = [];
	let cur: Prop[] | null = null;
	for (const line of unfold(text)) {
		if (/^BEGIN:VCARD$/i.test(line.trim())) cur = [];
		else if (/^END:VCARD$/i.test(line.trim())) {
			if (cur) cards.push(cur);
			cur = null;
		} else if (cur) {
			const p = parseLine(line);
			if (p) cur.push(p);
		}
	}

	return cards
		.map((props): ParsedCard => {
			const input = base();
			const get = (n: string) => props.filter((p) => p.name === n);
			const one = (n: string) => get(n)[0]?.value ?? '';

			const n = splitEsc(one('N'), ';').map(unesc);
			const fn = unesc(one('FN')).trim();
			input.name.family = (n[0] ?? '').trim();
			input.name.given = [n[1], n[2]].filter(Boolean).join(' ').trim();
			if (!input.name.given && !input.name.family && fn) {
				const parts = fn.split(/\s+/);
				input.name.family = parts.length > 1 ? parts.pop()! : '';
				input.name.given = parts.join(' ');
			}
			input.aliases = get('NICKNAME').flatMap((p) => splitEsc(p.value, ',').map(unesc).map((x) => x.trim())).filter(Boolean);

			const org = unesc(splitEsc(one('ORG'), ';')[0] ?? '').trim();
			const title = unesc(one('TITLE')).trim();
			if (org || title) input.employment = [{ companyName: org, role: title, from: null, to: null, ended: false, reportsTo: null, dottedTo: [], level: '' }];

			const label = (p: Prop) => p.types.find((x) => !['internet', 'pref', 'voice', 'x400'].includes(x)) ?? '';
			const emails = get('EMAIL').map((p) => unesc(p.value).trim()).filter(Boolean);
			input.channels = [
				...get('EMAIL').map((p) => ({ kind: 'email' as const, value: unesc(p.value).trim(), label: label(p) })),
				...get('TEL').map((p) => ({ kind: 'phone' as const, value: unesc(p.value).replace(/^tel:/i, '').trim(), label: label(p) })),
				...get('URL')
					.map((p) => ({ kind: 'url' as const, value: unesc(p.value).trim(), label: label(p) }))
					.filter((u) => !LINKEDIN.test(u.value)),
				...get('ADR').map((p) => ({
					kind: 'address' as const,
					value: splitEsc(p.value, ';').map(unesc).map((x) => x.trim()).filter(Boolean).join(', '),
					label: label(p)
				}))
			].filter((ch) => ch.value);
			input.linkedinUrl = get('URL').map((p) => unesc(p.value)).find((u) => LINKEDIN.test(u)) ?? '';

			const b = bday(one('BDAY'));
			const a = bday(one('ANNIVERSARY') || one('X-ANNIVERSARY'));
			input.dates = [
				...(b ? [{ kind: 'birthday' as const, label: '', ...b }] : []),
				...(a ? [{ kind: 'anniversary' as const, label: '', ...a }] : [])
			];
			input.tags = get('CATEGORIES')
				.flatMap((p) => splitEsc(p.value, ',').map(unesc))
				.map((x) => x.trim().toLowerCase().replace(/\s+/g, '-'))
				.filter(Boolean);
			input.notes = unesc(one('NOTE')).replace(/\r\n?/g, '\n').trim();
			return { input, name: [input.name.given, input.name.family].filter(Boolean).join(' ') || fn, emails };
		})
		.filter((c) => c.name);
}
