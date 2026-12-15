import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// The Android app and the website talk through `window.AndroidBridge`, which no
// compiler checks: Kotlin on one side, hand-written interfaces on the other, and a
// third copy in the e2e fake. The site is also deployed on its own, so phones run it
// with whatever app version they have.

const KOTLIN = 'src-tauri/gen/android/app/src/main/java/org/bocken/app/AndroidBridge.kt';
/** File → the interface (or type) in it that describes the bridge. */
const INTERFACES = {
	'src/lib/js/gps.svelte.ts': 'AndroidBridge',
	'src/lib/js/workoutNotification.svelte.ts': 'WorkoutBridge',
	'src/lib/js/haptics.ts': 'AndroidBridgeShape',
	'src/lib/components/UpdateBanner.svelte': 'Bridge'
} as const;

/**
 * What the oldest app still supported has (the first with intervals, March 2026), and
 * what came with the workout notification, which the site looks for as a whole (by
 * `startWorkoutService`). Anything newer has to be optional in the interface, so that
 * TypeScript insists on a check. Drop a line here only to give up on an old version.
 */
const OLDEST_APP = [
	'startLocationService', 'stopLocationService', 'getPoints', 'isTracking', 'pauseTracking', 'resumeTracking',
	'getIntervalState', 'getAvailableTtsVoices', 'hasTtsEngine', 'installTtsEngine'
];
const FIRST_WORKOUT_NOTIFICATION = [
	'startWorkoutService', 'updateWorkoutState', 'startWorkoutRest', 'stopWorkoutRest', 'stopWorkoutService',
	'isWorkoutServiceRunning', 'drainWorkoutActions', 'consumePendingRoute'
];

type Method = { name: string; params: string[]; returns: string; optional: boolean };

const KOTLIN_TYPES: Record<string, string> = {
	String: 'string', Int: 'number', Long: 'number', Float: 'number', Double: 'number', Boolean: 'boolean', Unit: 'void'
};

/** Methods the app offers; overloads are separate entries. */
function kotlinMethods(): Method[] {
	const source = readFileSync(KOTLIN, 'utf8');
	const out: Method[] = [];
	for (const m of source.matchAll(/@JavascriptInterface\s+fun (\w+)\(([^)]*)\)(?::\s*(\w+))?/g)) {
		const params = m[2].split(',').map((p) => p.trim()).filter(Boolean);
		out.push({
			name: m[1],
			params: params.map((p) => KOTLIN_TYPES[p.split(':')[1].trim()] ?? p),
			returns: KOTLIN_TYPES[m[3] ?? 'Unit'] ?? m[3],
			optional: false
		});
	}
	return out;
}

function parse(file: string): ts.SourceFile {
	let source = readFileSync(file, 'utf8');
	if (file.endsWith('.svelte')) source = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)![1];
	return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
}

/** Methods one of the site's interfaces expects. */
function siteMethods(file: string, typeName: string): Method[] {
	const out: Method[] = [];
	const sf = parse(file);
	const visit = (node: ts.Node): void => {
		const members = ts.isInterfaceDeclaration(node) && node.name.text === typeName
			? node.members
			: ts.isTypeAliasDeclaration(node) && node.name.text === typeName && ts.isTypeLiteralNode(node.type)
				? node.type.members
				: null;
		for (const member of members ?? []) {
			const fn = ts.isMethodSignature(member)
				? member
				: ts.isPropertySignature(member) && member.type && ts.isFunctionTypeNode(member.type)
					? member.type
					: null;
			if (!fn) continue;
			out.push({
				name: member.name!.getText(sf),
				params: fn.parameters.map((p) => p.type!.getText(sf)),
				returns: fn.type!.getText(sf),
				optional: !!member.questionToken
			});
		}
		ts.forEachChild(node, visit);
	};
	visit(sf);
	return out;
}

/** Method names in the e2e suite's fake app. */
function fakeMethods(): string[] {
	const sf = parse('tests/e2e/helpers/fakeGps.ts');
	const names: string[] = [];
	const visit = (node: ts.Node): void => {
		if (
			ts.isBinaryExpression(node) &&
			node.left.getText(sf).endsWith('.AndroidBridge') &&
			ts.isObjectLiteralExpression(node.right)
		) {
			names.push(...node.right.properties.map((p) => p.name!.getText(sf)));
		}
		ts.forEachChild(node, visit);
	};
	visit(sf);
	return names;
}

const app = kotlinMethods();
const site = Object.entries(INTERFACES).flatMap(([file, type]) => siteMethods(file, type).map((m) => ({ ...m, file })));

describe('AndroidBridge', () => {
	it('is found on both sides', () => {
		expect(app.length).toBeGreaterThan(30);
		for (const file of Object.keys(INTERFACES)) expect(site.some((m) => m.file === file), file).toBe(true);
	});

	it.each(site.map((m) => [m.name, m] as const))('%s: the app has it as the site calls it', (name, method) => {
		const signatures = app.filter((m) => m.name === name).map((m) => `(${m.params}) => ${m.returns}`);
		expect(signatures).toContain(`(${method.params}) => ${method.returns}`);
	});

	it('anything newer than the oldest supported app is optional on the site', () => {
		const known = [...OLDEST_APP, ...FIRST_WORKOUT_NOTIFICATION];
		expect(site.filter((m) => !m.optional && !known.includes(m.name)).map((m) => `${m.file}: ${m.name}`)).toEqual([]);
	});

	it('the e2e fake has every method the GPS and workout code expects, and no invented ones', () => {
		const fake = fakeMethods();
		const expected = site.filter((m) => m.file.startsWith('src/lib/js/') && !m.file.includes('haptics')).map((m) => m.name);
		expect(fake).toEqual(expect.arrayContaining(expected));
		expect(fake.filter((name) => !app.some((m) => m.name === name))).toEqual([]);
	});
});
