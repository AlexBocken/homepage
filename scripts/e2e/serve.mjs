// Serves a test build the way production does: the Node adapter's handler, plus
// the two things nginx does in front of it there — hike images from disk, and
// files the app hands over with `X-Accel-Redirect`.
//
// Usage: PORT=4173 node scripts/e2e/serve.mjs [build dir, default .e2e-build/build]

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseEnv } from 'node:util';

const ROOT = path.resolve(import.meta.dirname, '../..');
const build = path.resolve(ROOT, process.argv[2] ?? '.e2e-build/build');
const port = Number(process.env.PORT ?? 4173);

if (!fs.existsSync(path.join(build, 'handler.js'))) {
	console.error(`No test build in ${build} — run \`pnpm e2e:build\` first.`);
	process.exit(1);
}

for (const [key, value] of Object.entries(parseEnv(fs.readFileSync(path.join(ROOT, '.env.test'), 'utf8')))) {
	process.env[key] ??= value;
}
process.env.NODE_ENV = 'production';
process.env.ORIGIN = `http://localhost:${port}`;

const { handler } = await import(path.join(build, 'handler.js'));

const HIKES = path.join(ROOT, 'hikes-assets');
/** nginx's `internal` locations → directories, as in production. */
const INTERNAL = {
	'/protected-hikes/': HIKES,
	'/protected-fitness/': path.join(process.env.IMAGE_DIR, 'fitness')
};
const MIME = {
	'.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
	'.png': 'image/png', '.svg': 'image/svg+xml'
};

const mimeOf = (file) => MIME[path.extname(file || '').toLowerCase()] ?? 'application/octet-stream';

/** `rel` decoded and inside `dir`, or null. */
function resolveIn(dir, rel) {
	let file;
	try {
		file = path.join(dir, decodeURIComponent(rel));
	} catch {
		return null;
	}
	return file.startsWith(dir + path.sep) && fs.existsSync(file) ? file : null;
}

function sendFile(res, file, headers = {}) {
	if (!file) {
		res.writeHead(404).end();
		return;
	}
	res.writeHead(200, {
		'Content-Type': mimeOf(file),
		'Content-Length': fs.statSync(file).size,
		...headers
	});
	fs.createReadStream(file).pipe(res);
}

/** Answer an `X-Accel-Redirect` with the file it points to. Kit sets its headers
 *  first and then calls `writeHead(status)`, so that is the moment to step in. */
function handleAccel(res) {
	res.writeHead = (...args) => {
		delete res.writeHead; // back to the real one
		const target = res.getHeader('x-accel-redirect');
		if (!target) return res.writeHead(...args);

		const prefix = Object.keys(INTERNAL).find((p) => String(target).startsWith(p));
		const file = prefix && resolveIn(INTERNAL[prefix], String(target).slice(prefix.length));
		const body = file ? fs.readFileSync(file) : '';
		res.removeHeader('x-accel-redirect');
		res.writeHead(file ? 200 : 404, { 'Content-Type': mimeOf(file), 'Content-Length': body.length });
		res.end(body);
		// The app goes on to end its own, empty response.
		res.write = () => true;
		res.end = () => res;
		return res;
	};
}

http
	.createServer((req, res) => {
		const pathname = (req.url ?? '/').split('?')[0];
		const image = pathname.match(/^\/hikes\/([^/]+\/images\/[^/]+)$/);
		if (image) return sendFile(res, resolveIn(HIKES, image[1]), { 'Cache-Control': 'public, max-age=3600' });
		handleAccel(res);
		handler(req, res, () => res.writeHead(404).end());
	})
	.listen(port, '127.0.0.1', () => console.log(`e2e server on ${process.env.ORIGIN} (${path.basename(build)})`));
