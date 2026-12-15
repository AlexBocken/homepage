// Stands in for https://bocken.org during the e2e run. The app loads recipe
// photos, stickers, shopping icons and avatars from there by absolute URL;
// Chromium is started with a resolver rule that sends the name here instead
// (playwright.config.ts), which holds for service workers too.
//
// Stickers and shopping icons are the real files, everything else under /static/
// a one-pixel image. Every answer carries `x-e2e-stand-in`, so a test can tell
// a response came from here.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const PORT = Number(process.env.PORT ?? 4443);
const CERT_DIR = path.join(ROOT, 'tests/e2e/.tmp/stand-in');
const PIXEL = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
	'base64'
);
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png' };

const key = path.join(CERT_DIR, 'key.pem');
const cert = path.join(CERT_DIR, 'cert.pem');
if (!fs.existsSync(cert)) {
	fs.mkdirSync(CERT_DIR, { recursive: true });
	execFileSync('openssl', [
		'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650',
		'-subj', '/CN=bocken.org', '-addext', 'subjectAltName=DNS:bocken.org',
		'-keyout', key, '-out', cert
	], { stdio: 'ignore' });
}

https
	.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
		const headers = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Expose-Headers': 'x-e2e-stand-in',
			'Cache-Control': 'public, max-age=31536000, immutable',
			'x-e2e-stand-in': '1'
		};
		const pathname = path.posix.normalize(decodeURIComponent((req.url ?? '/').split('?')[0]));
		const real = pathname.match(/^\/static\/((?:stickers|shopping-icons)\/.+)$/);
		if (real) {
			const file = path.join(ROOT, 'static', real[1]);
			if (!fs.existsSync(file)) return res.writeHead(404, headers).end();
			return res.writeHead(200, { ...headers, 'Content-Type': MIME[path.extname(file)] }).end(fs.readFileSync(file));
		}
		if (!pathname.startsWith('/static/')) return res.writeHead(404, headers).end();
		res.writeHead(200, { ...headers, 'Content-Type': 'image/png' }).end(PIXEL);
	})
	.listen(PORT, '127.0.0.1', () => console.log(`bocken.org stand-in on ${PORT}`));
