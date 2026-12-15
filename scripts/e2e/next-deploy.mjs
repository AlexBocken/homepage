// Derives a second "deploy" from the test build, for the service-worker tests:
// same code, but every file in _app/immutable has a new name, the version is
// new, and three files from static/ are kept, changed and removed. That is what
// a client sees of a deploy, for the price of a few seconds instead of a second
// full build. It does not cover what a real one can also do: code that behaves
// differently, or chunks being split up differently.
//
// Usage: node scripts/e2e/next-deploy.mjs   (.e2e-build/build → build-next)

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../.e2e-build');
const FROM = path.join(ROOT, 'build');
const TO = path.join(ROOT, 'build-next');

/** Served by both deploys' tests; none is in the service worker's precache. */
const CHANGED = 'pen.svg';
const REMOVED = 'plus.svg';

const sha = (data) => createHash('sha256').update(data);
const walk = (dir) =>
	fs.readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((e) => e.isFile())
		.map((e) => path.join(e.parentPath, e.name));

// Hard links: the 170 MB of media are the same bytes in both. Anything edited
// below is unlinked first, so the original stays as it is.
fs.rmSync(TO, { recursive: true, force: true });
for (const file of walk(FROM)) {
	const target = path.join(TO, path.relative(FROM, file));
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.linkSync(file, target);
}
const replace = (file, data) => {
	fs.unlinkSync(file);
	fs.writeFileSync(file, data);
};

// The 8 characters before the extension are the hash. Swapped for 8 others → same length, so sizes in the asset table stay right.
const names = new Map();
for (const file of walk(path.join(TO, 'client/_app/immutable'))) {
	const m = path.basename(file).match(/^(.*)([\w-]{8})(\.\w+)$/);
	if (!m) throw new Error(`unexpected immutable file name: ${file}`);
	names.set(m[0], m[1] + sha(m[2]).digest('hex').slice(0, 8) + m[3]);
}

const worker = fs.readFileSync(path.join(FROM, 'client/service-worker.js'), 'utf8');
const version = worker.match(/version:\s*[`"'](\d{13})[`"']/)?.[1];
if (!version) throw new Error('no version found in service-worker.js');
const nextVersion = String(Number(version) + 60_000);

/** Anything that could be a file name in code, CSS, HTML or JSON. */
const TOKEN = /[^\s"'`/\\()=,;:]+\.\w+/g;
const swap = (text) =>
	text
		.replace(TOKEN, (name) => names.get(name) ?? name)
		.replaceAll(version, nextVersion);

for (const file of walk(TO)) {
	if (!/\.(js|css|json|html|mjs)$/.test(file) || file.includes('/client/fitness/')) continue;
	const before = fs.readFileSync(file, 'utf8');
	const after = swap(before);
	if (after !== before) replace(file, after);
}
for (const file of walk(path.join(TO, 'client/_app/immutable'))) {
	fs.renameSync(file, path.join(path.dirname(file), names.get(path.basename(file))));
}

// static/: one file changed, one gone, the rest as it was.
const changed = path.join(TO, 'client', CHANGED);
const oldHash = sha(fs.readFileSync(changed)).digest('hex').slice(0, 12);
replace(changed, fs.readFileSync(changed, 'utf8') + '<!-- next deploy -->');
const newHash = sha(fs.readFileSync(changed)).digest('hex').slice(0, 12);
fs.unlinkSync(path.join(TO, 'client', REMOVED));

const nextWorker = path.join(TO, 'client/service-worker.js');
const edit = (text, from, to) => {
	if (text.split(from).length !== 2) throw new Error(`expected exactly one ${from}`);
	return text.replace(from, to);
};
let code = fs.readFileSync(nextWorker, 'utf8');
code = edit(code, oldHash, newHash);
const removedEntry = code.match(new RegExp(`["'\`]/${REMOVED.replace('.', '\\.')}["'\`]:["'\`]\\w{12}["'\`],?`))?.[0];
if (!removedEntry) throw new Error(`${REMOVED} is not in the worker's hash list`);
replace(nextWorker, edit(code, removedEntry, ''));

// The server answers from a table of sizes and etags taken at build time.
const tableFile = path.join(TO, 'adapter-node.js');
const table = fs.readFileSync(tableFile, 'utf8').split('\n').map((line) => {
	const m = line.match(/^export const (assets|prerendered_assets) = JSON\.parse\((.*)\);$/);
	if (!m) return line;
	const data = JSON.parse(JSON.parse(m[2]));
	const dir = path.join(TO, m[1] === 'assets' ? 'client' : 'prerendered');
	data.entries = data.entries.filter(([, entry]) => fs.existsSync(path.join(dir, entry.file)));
	for (const [, entry] of data.entries) {
		const body = fs.readFileSync(path.join(dir, entry.file));
		entry.size = body.length;
		entry.etag = sha(body).digest('base64url');
	}
	return `export const ${m[1]} = JSON.parse(${JSON.stringify(JSON.stringify(data))});`;
});
replace(tableFile, table.join('\n'));

// Every renamed file must be gone by its old name, from the code too.
const left = walk(TO).filter((f) => /\.(js|css|html)$/.test(f) && !f.includes('/client/fitness/'))
	.filter((f) => {
		const text = fs.readFileSync(f, 'utf8');
		return (text.match(TOKEN) ?? []).some((token) => names.has(token));
	});
if (left.length) throw new Error(`old chunk names left in: ${left.slice(0, 5).join(', ')}`);
console.log(`  next deploy: ${names.size} files renamed, version ${version} → ${nextVersion}`);
