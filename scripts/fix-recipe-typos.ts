/**
 * Apply proofreading fixes (typos, spelling, grammar) to recipe text in MongoDB.
 *
 * The fixes live in scripts/recipe-typo-fixes.json as substring replacements:
 *   { short_name, path, old, new, why }
 * `path` is the dotted field path inside the recipe document (array indices
 * included, e.g. "instructions.0.steps.3" or "translations.en.addendum").
 *
 * Each fix replaces `old` with `new` inside that one field, and only if `old`
 * occurs there exactly once. A field that already holds the fixed text is
 * reported as "already applied", so the script is idempotent and can be re-run.
 * The write is conditional on every touched field still holding the value read,
 * so a recipe edited between read and write is skipped, not clobbered.
 *
 * Plain Node runs it (native TypeScript type stripping); it needs only
 * mongoose, which is a production dependency — no vite-node required.
 *
 * Usage:
 *   node scripts/fix-recipe-typos.ts            # dry run: shows every change
 *   node scripts/fix-recipe-typos.ts --apply    # write
 *   MONGO_URL='mongodb://…' node scripts/fix-recipe-typos.ts --apply
 *
 * Production (DB only listens on the server's localhost), through a tunnel:
 *   ssh -N -L 27018:127.0.0.1:27017 root@bocken.org &
 *   MONGO_URL='mongodb://USER:PASS@127.0.0.1:27018/recipes?authSource=admin' \
 *     node scripts/fix-recipe-typos.ts            # check first
 *   … then again with --apply
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose from 'mongoose';

type Fix = { short_name: string; path: string; old: string; new: string; why?: string };

const APPLY = process.argv.includes('--apply');
const HERE = import.meta.dirname ?? '.';
const FIXES_FILE = resolve(HERE, 'recipe-typo-fixes.json');

function mongoUrl(): string {
	if (process.env.MONGO_URL) return process.env.MONGO_URL;
	const m = readFileSync(resolve(HERE, '..', '.env'), 'utf-8').match(/^MONGO_URL="?([^"\n]+)"?/m);
	if (!m) throw new Error('MONGO_URL not set and not found in .env');
	return m[1];
}

function getPath(doc: unknown, path: string): unknown {
	let cur: unknown = doc;
	for (const key of path.split('.')) {
		if (cur == null || typeof cur !== 'object') return undefined;
		cur = (cur as Record<string, unknown>)[key];
	}
	return cur;
}

function count(hay: string, needle: string): number {
	let n = 0;
	for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) n++;
	return n;
}

/** Short excerpt around the change, for the dry-run log. */
function context(value: string, needle: string): string {
	const i = value.indexOf(needle);
	const from = Math.max(0, i - 30);
	const to = Math.min(value.length, i + needle.length + 30);
	return (from > 0 ? '…' : '') + value.slice(from, to).replace(/\n/g, '⏎') + (to < value.length ? '…' : '');
}

async function main() {
	const fixes: Fix[] = JSON.parse(readFileSync(FIXES_FILE, 'utf-8'));
	const byRecipe = new Map<string, Fix[]>();
	for (const f of fixes) {
		if (!byRecipe.has(f.short_name)) byRecipe.set(f.short_name, []);
		byRecipe.get(f.short_name)!.push(f);
	}

	await mongoose.connect(mongoUrl());
	const recipes = mongoose.connection.db!.collection('recipes');
	console.log(`${APPLY ? 'APPLYING' : 'DRY RUN'} — ${fixes.length} fixes across ${byRecipe.size} recipes\n`);

	const stats = { applied: 0, already: 0, failed: 0, recipesWritten: 0, recipesConflict: 0 };

	for (const [shortName, list] of byRecipe) {
		const doc = await recipes.findOne({ short_name: shortName });
		if (!doc) {
			console.log(`✗ ${shortName}: recipe not found (${list.length} fixes skipped)`);
			stats.failed += list.length;
			continue;
		}

		const original = new Map<string, string>(); // path → value as read
		const updated = new Map<string, string>(); // path → value after fixes
		const lines: string[] = [];

		for (const f of list) {
			const current = updated.get(f.path) ?? getPath(doc, f.path);
			if (typeof current !== 'string') {
				lines.push(`  ✗ ${f.path}: no string at this path`);
				stats.failed++;
				continue;
			}
			const n = count(current, f.old);
			// A fix whose replacement contains the original ("</p" → "</p>") still
			// finds `old` once it has run; check for the result first so a re-run
			// doesn't apply it twice.
			if (f.new.includes(f.old) && current.includes(f.new)) {
				lines.push(`  = ${f.path}: already applied`);
				stats.already++;
			} else if (n === 1) {
				if (!original.has(f.path)) original.set(f.path, current);
				updated.set(f.path, current.replace(f.old, () => f.new));
				lines.push(`  ✓ ${f.path}${f.why ? `  (${f.why})` : ''}\n      - ${context(current, f.old)}\n      + ${context(updated.get(f.path)!, f.new)}`);
				stats.applied++;
			} else if (n === 0 && f.new && current.includes(f.new)) {
				lines.push(`  = ${f.path}: already applied`);
				stats.already++;
			} else {
				lines.push(`  ✗ ${f.path}: "${f.old}" found ${n}× (need exactly 1) — field changed since the dump?`);
				stats.failed++;
			}
		}

		console.log(`${shortName}`);
		console.log(lines.join('\n'));

		if (!APPLY || updated.size === 0) continue;

		const filter: Record<string, unknown> = { _id: doc._id };
		for (const [p, v] of original) filter[p] = v;
		const res = await recipes.updateOne(filter, { $set: Object.fromEntries(updated) });
		if (res.modifiedCount === 1) stats.recipesWritten++;
		else {
			console.log(`  ⚠ not written: the recipe changed while this ran — re-run to retry`);
			stats.recipesConflict++;
		}
	}

	console.log(
		`\n${stats.applied} fixes ${APPLY ? 'applied' : 'would apply'}, ${stats.already} already applied, ${stats.failed} failed` +
			(APPLY ? `; ${stats.recipesWritten} recipes written, ${stats.recipesConflict} conflicts` : '') +
			(APPLY ? '' : '\nDry run — nothing written. Re-run with --apply.')
	);
	await mongoose.disconnect();
	if (stats.failed || stats.recipesConflict) process.exitCode = 1;
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
