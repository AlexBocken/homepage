#!/usr/bin/env bash
# Production build for the e2e suite, into .e2e-build/ (gitignored). Kept apart
# from build/ and .svelte-kit/, so deploy.sh can't ship it and a running dev
# server doesn't notice it.
#
#   bash scripts/e2e/build.sh            # build
#   E2E_REUSE_BUILD=1 bash …/build.sh    # keep the last one, if there is one
#
# `vite build` is called directly: the prebuild/postbuild hooks of `pnpm build`
# rewrite tracked files, download models and write into build/. What they
# generate has to exist already, as it does after any `pnpm build`.
set -euo pipefail
cd "$(dirname "$0")/../.."

OUT=.e2e-build

if [[ "${E2E_REUSE_BUILD:-0}" == "1" && -f $OUT/build/handler.js ]]; then
	echo "♻️  Reusing the test build from $(date -r $OUT/build/handler.js '+%F %H:%M')"
	newer=$(find src static vite.config.ts package.json .env.test -newer $OUT/build/handler.js -type f -print -quit)
	[[ -z "$newer" ]] || echo "⚠️  $newer (and maybe more) changed since — run without E2E_REUSE_BUILD to test it."
	exit 0
fi

for f in src/lib/data/hikes.generated.ts src/lib/data/hikeAreaPlaceholder.generated.ts; do
	[[ -f $f ]] || { echo "❌ $f is missing — run \`pnpm hikes:build\` once first." >&2; exit 1; }
done

set -a; # shellcheck disable=SC1091
source .env.test; set +a

# Kit also notes its output folder in this file, which the editor and
# `pnpm check` read; put it back so they keep looking in .svelte-kit/.
TSCONFIG='node_modules/$app/tsconfig.json'
if [[ -f $TSCONFIG ]]; then
	saved=$(mktemp)
	cp -p "$TSCONFIG" "$saved"
	trap 'mv "$saved" "$TSCONFIG"' EXIT
fi

echo "🏗️  Building for e2e…"
start=$SECONDS
E2E_BUILD=1 VITE_CACHE_DIR=node_modules/.vite-e2e-build pnpm exec vite build --logLevel warn
node scripts/e2e/next-deploy.mjs
echo "🏗️  Built in $((SECONDS - start)) s"
