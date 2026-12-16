import { sveltekit, type Config as KitConfig } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import { createReadStream, readFileSync, promises as fs } from 'node:fs';
import path from 'node:path';
import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { mdsvex } from 'mdsvex';
import { createHash } from 'node:crypto';

/** In `vite dev`, hike image binaries live in `hikes-assets/` (outside `/static`
 *  so they aren't bundled into the Node build). In production nginx serves them
 *  directly from `/var/www/static/hikes/`; the SvelteKit dev server has no
 *  nginx in front, so we intercept `/hikes/<slug>/images/<file>` here and
 *  stream the file off disk. Private images (`/hikes/<slug>/private/<file>`)
 *  intentionally fall through to the SvelteKit endpoint, which enforces auth. */
function hikeImagesDevPlugin(): Plugin {
	const ROOT = path.resolve(process.cwd(), 'hikes-assets');
	const MIME: Record<string, string> = {
		'.avif': 'image/avif',
		'.webp': 'image/webp',
		'.jpg': 'image/jpeg',
		'.jpeg': 'image/jpeg',
		'.png': 'image/png',
		'.svg': 'image/svg+xml'
	};
	return {
		name: 'hike-images-dev',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use(async (req, res, next) => {
				const url = req.url ?? '';
				const m = url.match(/^\/hikes\/([^/]+)\/images\/([^/?#]+)(?:[?#].*)?$/);
				if (!m) return next();
				// Slug and filename ship URL-encoded (e.g. "ü" → "%C3%BC"),
				// but the on-disk directory uses the raw UTF-8 character.
				// Decode before joining, else everything under a slug with
				// non-ASCII characters 404s in dev.
				let slug: string, file: string;
				try {
					slug = decodeURIComponent(m[1]);
					file = decodeURIComponent(m[2]);
				} catch {
					return next();
				}
				if (slug.includes('..') || file.includes('..')) return next();
				const filePath = path.join(ROOT, slug, 'images', file);
				try {
					const stat = await fs.stat(filePath);
					const mime = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
					res.setHeader('Content-Type', mime);
					res.setHeader('Content-Length', String(stat.size));
					res.setHeader('Cache-Control', 'public, max-age=3600');
					createReadStream(filePath).pipe(res);
				} catch {
					next();
				}
			});
		}
	};
}

/** `virtual:faith-routes`: the faith section's `+page.svelte` paths, for the
 *  offline sync to expand into URLs. Only the paths: `import.meta.glob` would
 *  also make every faith page a lazy import of the sync code, which the home
 *  page loads, and SvelteKit then misfiles CSS the home page needs at SSR
 *  (LinksGrid, reached through the faith page first) as lazily loaded. */
function faithRoutesPlugin(): Plugin {
	const ID = 'virtual:faith-routes';
	const RESOLVED = '\0' + ID;
	const DIR = 'src/routes/[faithLang=faithLang]';
	return {
		name: 'faith-routes',
		resolveId: (id) => (id === ID ? RESOLVED : undefined),
		async load(id) {
			if (id !== RESOLVED) return;
			const files = await fs.readdir(path.resolve(DIR), { recursive: true });
			const pages = files
				.filter((f) => path.basename(f) === '+page.svelte')
				.map((f) => `/${DIR}/${f.split(path.sep).join('/')}`)
				.sort();
			return `export default ${JSON.stringify(pages)};`;
		}
	};
}

const STATIC = path.resolve('static');

/** URL pathname → content hash of every file under a folder of `static/`. */
async function hashStatic(dir: string): Promise<Record<string, string>> {
	const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
	const hashes: Record<string, string> = {};
	for (const entry of entries) {
		if (!entry.isFile()) continue;
		const file = path.join(entry.parentPath, entry.name);
		const segments = path.relative(STATIC, file).split(path.sep);
		if (segments.some((s) => s.startsWith('.'))) continue;
		// Encoded the way `url.pathname` spells it in the service worker's fetch handler.
		const { pathname } = new URL(`/${segments.join('/')}`, 'http://localhost');
		hashes[pathname] = createHash('sha256').update(await fs.readFile(file)).digest('hex').slice(0, 12);
	}
	return hashes;
}

/** `virtual:exercise-motion`: the exercise loops `pnpm motion render` left in
 *  `static/fitness/motion/` (not in git, so there may be none). The exercise
 *  pages learn from it which exercises have one, and its hash in the URL makes
 *  browsers fetch a re-rendered loop. A running dev server follows the folder. */
/** `virtual:exercise-icons`: the outlines in `static/fitness/motion/icons.svg` by exercise id, so that the server
 *  can write the first icons of a list into the page instead of making it wait for the file. */
function exerciseMotionPlugin(): Plugin {
	const ID = 'virtual:exercise-motion';
	const ICONS = 'virtual:exercise-icons';
	const RESOLVED = '\0' + ID;
	const RESOLVED_ICONS = '\0' + ICONS;
	const DIR = path.join(STATIC, 'fitness', 'motion');
	return {
		name: 'exercise-motion',
		resolveId: (id) => (id === ID ? RESOLVED : id === ICONS ? RESOLVED_ICONS : undefined),
		async load(id) {
			if (id === RESOLVED_ICONS) {
				const svg = await fs.readFile(path.join(DIR, 'icons.svg'), 'utf8').catch(() => '');
				const icons: Record<string, { figure: string; gear?: string }> = {};
				for (const [, name, gear, d] of svg.matchAll(/<path id="([\w-]+)(\.gear)?" d="([^"]*)"/g)) {
					if (gear) icons[name].gear = d;
					else icons[name] = { figure: d };
				}
				return `export default ${JSON.stringify(icons)};`;
			}
			if (id !== RESOLVED) return;
			const hashes = await hashStatic(DIR).catch((e) => {
				if (e.code === 'ENOENT') return {};
				throw e;
			});
			return `export default ${JSON.stringify(hashes)};`;
		},
		configureServer(server) {
			let timer: NodeJS.Timeout | undefined;
			server.watcher.on('all', (_event, file) => {
				if (!file.startsWith(DIR + path.sep)) return;
				clearTimeout(timer);
				timer = setTimeout(() => {
					const { moduleGraph } = server.environments.ssr;
					const modules = [RESOLVED, RESOLVED_ICONS].flatMap((id) => moduleGraph.getModuleById(id) ?? []);
					if (!modules.length) return;
					for (const module of modules) moduleGraph.invalidateModule(module);
					server.environments.client.hot.send({ type: 'full-reload' });
				}, 300);
			});
		}
	};
}

/** `virtual:static-hashes`: URL pathname → content hash of every file in
 *  `static/`, so the service worker can tell across deploys which ones changed.
 *  `$app/manifest` only lists the paths. */
function staticHashesPlugin(): Plugin {
	const ID = 'virtual:static-hashes';
	const RESOLVED = '\0' + ID;
	return {
		name: 'static-hashes',
		resolveId: (id) => (id === ID ? RESOLVED : undefined),
		async load(id) {
			if (id !== RESOLVED) return;
			return `export default ${JSON.stringify(await hashStatic(STATIC))};`;
		}
	};
}

/** sha256 CSP sources for the inline <script>s in app.html (the no-flash theme
 *  setter). SvelteKit nonces/hashes only its own inline scripts, so these are
 *  allowed by hash — computed here so editing the script can't silently leave a
 *  stale hash behind and block it. */
const appHtmlScriptHashes = [...readFileSync('src/app.html', 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
	.map(([, body]) => (`sha256-${createHash('sha256').update(body).digest('base64')}` as const));

/** Test builds (scripts/e2e/build.sh) keep everything in a folder of their own,
 *  so they can neither be deployed nor get in the way of the dev server, and
 *  take no values from .env: `env` in there doesn't exist. */
const e2eBuild = process.env.E2E_BUILD ? '.e2e-build' : null;

/** SvelteKit + vite-plugin-svelte options (formerly svelte.config.js). */
const svelteKitConfig: KitConfig = {
	extensions: ['.svelte', '.svx'],
	preprocess: [
		vitePreprocess(),
		mdsvex({
			extensions: ['.svx'],
			layout: {
				hike: 'src/lib/components/hikes/HikeMdxLayout.svelte'
			}
		})
	],
	// `resolve()` returns absolute paths. The default (relative) had the
	// server render "../../../glaube/bibel" on deep pages, which the
	// layouts' active-link checks compared against the absolute pathname
	// and lost — the nav lit up only after hydration. The site lives at
	// the root, so absolute paths cost nothing.
	paths: { relative: false },
	...(e2eBuild && { outDir: `${e2eBuild}/kit`, env: { dir: `${e2eBuild}/env` } }),
	adapter: adapter({
		out: e2eBuild ? `${e2eBuild}/build` : 'build',
		// Precompression is handled by scripts/precompress.ts in postbuild.
		// The adapter's own precompress is single-threaded and brotli-q11s every
		// file in build/client — including ~90 MB of already-compressed media and
		// 20 MB+ text blobs — adding minutes to the build for no gain. Our step is
		// parallel, skips binaries, and tunes brotli quality by size.
		precompress: false
	}),
	// Content-Security-Policy. `auto` nonces SvelteKit's inline bootstrap on
	// rendered pages and hashes it on prerendered ones. The header (or, when
	// prerendered, a <meta> — which can't carry frame-ancestors) is the only
	// CSP; src/hooks.server.ts adds `frame-ancestors 'none'` on responses that
	// lack one (API, endpoints). Styles are left open: components use inline
	// style attributes throughout.
	//  - wasm-unsafe-eval: ZXing (barcode scan) and MediaPipe (pose) compile
	//    WebAssembly; it does not allow JS eval.
	//  - worker-src blob:: maplibre may spawn its worker from a blob URL.
	//  - Everything else loads from our own origin — no third-party scripts.
	csp: {
		mode: 'auto',
		directives: {
			'script-src': ['self', 'wasm-unsafe-eval', ...appHtmlScriptHashes],
			'worker-src': ['self', 'blob:'],
			'object-src': ['none'],
			'base-uri': ['self'],
			'frame-ancestors': ['none']
		}
	},
	serviceWorker: {
		// Don't auto-register for every visitor. The SW (offline caching) is only
		// wanted in the installed PWA / Tauri app — a plain browser tab would
		// otherwise install it and start serving stale cached content. Registration
		// is gated to standalone/app contexts in src/routes/+layout.svelte.
		register: false
	},
	prerender: {
		// The only intentionally-static pages are the /errors/[status] set (via
		// that route's EntryGenerator). /hikes used to be prerendered too, until
		// that turned out to bake `session: null` into its payload — see the
		// comment in src/routes/hikes/+page.ts. With the crawler on, it follows
		// the global nav and tries to prerender the whole dynamic, DB-/ML-backed
		// app — which runs the forked prerender worker out of heap
		// (ERR_WORKER_OUT_OF_MEMORY) and fails the build. Disable crawling: the
		// prerendered set is then driven entirely by `prerender = true` +
		// EntryGenerator.
		crawl: false,
		handleHttpError: ({ path, message }) => {
			// Defensive: hike image binaries live in `hikes-assets/`, outside
			// `/static` (nginx serves them in prod, a Vite middleware in dev —
			// see vite.config.ts), so the crawler can't fetch them. Harmless
			// while crawl is off, but keeps a 404 from failing the build if
			// crawling is ever re-enabled.
			if (/^\/hikes\/[^/]+\/images\//.test(path)) return;
			throw new Error(message);
		}
	}
};

export default defineConfig({
	...(e2eBuild && { envDir: `${e2eBuild}/env` }),
	// A second dev server (the e2e one) must not share the pre-bundled deps with
	// the everyday one on :5173: re-optimising rewrites the chunk hashes under
	// the running server and blanks its pages. Playwright sets its own dir.
	cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
	css: {
		lightningcss: {
			targets: {
				chrome: (80 << 16),
				firefox: (80 << 16),
				safari: (14 << 16),
			}
		}
	},
	server: {
		allowedHosts: ["bocken.org"],
		// A test build finishing would otherwise reload every open page.
		watch: { ignored: ["**/.e2e-build/**"] }
	},
	plugins: [hikeImagesDevPlugin(), faithRoutesPlugin(), staticHashesPlugin(), exerciseMotionPlugin(), sveltekit(svelteKitConfig)],
	resolve: {
		alias: {
			// romcal ships the 1969 bundles inside its workspace dir but does not
			// re-export them, so exports-field resolution blocks a direct import. Point
			// the scoped package names at the bundle directories so both the TS types
			// (index.d.ts, via tsconfig `paths`) and the ESM entry (esm/index.js)
			// resolve via their package.json.
			'@romcal/calendar.general-roman': path.resolve('node_modules/romcal/rites/roman1969/dist/bundles/general-roman'),
			'@romcal/calendar.switzerland': path.resolve('node_modules/romcal/rites/roman1969/dist/bundles/switzerland')
		}
	},
	optimizeDeps: {
		exclude: ['barcode-detector']
	},
	// Split the large dependencies into their own chunks (browser bundle only).
	// SvelteKit 3 sets `codeSplitting` on the client output itself, which makes
	// rolldown ignore `manualChunks`; groups merge with SvelteKit's own instead.
	// Scoped to `client`: the service worker is built as a single file.
	environments: {
		client: {
			build: {
				rolldownOptions: {
					output: {
						codeSplitting: {
							groups: [
								{ name: 'chart', test: /node_modules[\\/].*chart\.js/ },
								{ name: 'auth', test: /node_modules[\\/].*@auth[\\/]sveltekit/ },
								{ name: 'barcode', test: /node_modules[\\/].*(barcode-detector|zxing-wasm)/ },
								{ name: 'leaflet', test: /node_modules[\\/].*[\\/]leaflet[\\/]/ }
							]
						}
					}
				}
			}
		}
	}
});
