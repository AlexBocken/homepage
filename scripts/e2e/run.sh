#!/usr/bin/env bash
# One-command e2e: bring up the isolated stack, provision Authentik, clone
# realistic dev content + overlay fixtures, then run Playwright. Args are passed
# through to `playwright test` (e.g. --ui, --project=chromium, a spec path).
#
#   bash scripts/e2e/run.sh                 # full suite
#   bash scripts/e2e/run.sh recipes/        # one folder
#   KEEP_UP=1 bash scripts/e2e/run.sh       # leave the stack running afterwards
#   E2E_REUSE_BUILD=1 bash …/run.sh         # test the last build again
#   E2E_SERVER=dev bash …/run.sh            # against `vite dev`, without a build
set -euo pipefail
cd "$(dirname "$0")/../.."

# First, so that a broken build fails before the stack goes up.
[[ "${E2E_SERVER:-build}" == "dev" ]] || bash scripts/e2e/build.sh

COMPOSE="docker compose -f docker-compose.test.yml"

# Load fixed test env (also gives the scripts their source/dest DB URLs).
set -a; # shellcheck disable=SC1091
source .env.test; set +a

cleanup() {
	if [[ "${KEEP_UP:-0}" != "1" ]]; then
		echo "🧹 Tearing down test stack (KEEP_UP=1 to keep it)…"
		$COMPOSE down -v
	fi
}
trap cleanup EXIT

echo "🐳 Starting Mongo + Authentik…"
$COMPOSE up -d --wait

echo "🔐 Provisioning Authentik…"
node scripts/e2e/provision-authentik.mjs

echo "📋 Cloning dev content (graceful skip if dev DB is absent)…"
node scripts/e2e/clone-dev.mjs

echo "🌱 Applying deterministic overlay…"
node scripts/e2e/seed.mjs

echo "🎭 Running Playwright…"
pnpm exec playwright test "$@"
