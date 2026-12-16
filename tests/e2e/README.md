# End-to-end tests (Playwright)

Greenfield e2e suite that drives the app as a real user against a **fully isolated,
disposable stack** — a throwaway MongoDB and a real **Authentik** OIDC provider —
so authentication and permission gating are exercised for real (no auth bypass).

It tests a **production build** served by the Node adapter, not the dev server:
the service worker, minified CSS, code splitting and every `if (dev)` branch only
behave as deployed there.

## Quick start

```bash
pnpm test:e2e            # build → up → provision → seed → run → tear down
pnpm test:e2e:reuse      # same, on the last test build (when only tests changed)
pnpm test:e2e:dev        # same, against `vite dev`: no build, no pwa project
pnpm test:e2e:keep       # same, but leave the stack running (KEEP_UP=1)
pnpm test:e2e:ui         # Playwright UI mode (keeps the stack up)

# Manual control of the stack:
pnpm e2e:up              # start Mongo+Authentik, provision, clone+seed
pnpm e2e:seed            # re-run clone + overlay only
pnpm e2e:down            # stop and wipe the stack (-v)
pnpm e2e:build           # (re)build the app for the tests, nothing else
```

With the stack up and a test build there, `pnpm exec playwright test <spec>` is
enough; set `E2E_SERVER=dev` to run it against `vite dev`.

Requires Docker. The stack uses shifted ports (Mongo `27018`, Authentik `9100`)
and the compose project name `bocken-e2e`, so it never collides with a dev stack.

## How it fits together

| Piece | File | Purpose |
|---|---|---|
| Stack | `docker-compose.test.yml` | Mongo + Authentik (postgres/redis/server/worker), ephemeral volumes |
| Fixed env | `.env.test` | Constants shared by the build, the app runtime, and the harness |
| Authentik provisioning | `scripts/e2e/provision-authentik.mjs` | Groups, users, OIDC provider/app, scope mapping (nickname+groups) |
| Realistic data | `scripts/e2e/clone-dev.mjs` | Clones non-personal content from the dev DB (graceful skip if absent) |
| Deterministic overlay | `scripts/e2e/seed.mjs` | Upserts guaranteed fixtures tests key on |
| Test build | `scripts/e2e/build.sh` | Production build into the gitignored `.e2e-build/`, from `.env.test` only |
| App server | `scripts/e2e/serve.mjs` | That build's handler, plus what nginx does in production: hike images, `X-Accel-Redirect` |
| bocken.org | `scripts/e2e/bocken-stand-in.mjs` | Answers for `https://bocken.org` (photos, stickers, icons, avatars) |
| Next deploy | `scripts/e2e/next-deploy.mjs` | A second build derived from the first, for the service-worker tests |
| Orchestration | `scripts/e2e/run.sh` | build → up → provision → clone → seed → `playwright test` → teardown |
| Login + roles | `tests/e2e/helpers/auth.ts`, `auth.setup.ts` | Real Authentik login per role → saved storageState |
| Users matrix | `tests/e2e/users.json` | The permission profiles (see below) |

### Test users (permission matrix)

Defined in `users.json`, provisioned into Authentik, password from `E2E_USER_PASSWORD`.

| role (storageState) | username | groups |
|---|---|---|
| `full` | `e2e_full` | rezepte_users, cospend, task_users, fitness |
| `none` | `e2e_none` | — (logged in, no groups) |
| `recipes` | `e2e_recipes` | rezepte_users |
| `cospend` | `e2e_cospend` | cospend |
| `tasks` | `e2e_tasks` | task_users |
| `fitness` | `e2e_fitness` | fitness |
| `anna` | `anna` | all (drives anna-only branches) |

Use a role in a test:

```ts
import { storageStateFor, ANONYMOUS } from '../helpers/auth';
test.use({ storageState: storageStateFor('full') }); // or ANONYMOUS for logged-out
```

## The test build

`.e2e-build/` is separate from `build/` and `.svelte-kit/`, so `deploy.sh` can't
ship it and a running dev server isn't disturbed. It never reads `.env`: a
variable missing from `.env.test` fails the build, so add new ones from
`src/env.ts` there too. Services point nowhere.

The prebuild and postbuild hooks of `pnpm build` don't run (they rewrite tracked
files, download models and write into `build/`). The generated files they produce
have to exist, as they do after any normal build. Not covered as a result: the
standalone nginx error pages and the precompressed assets.

Chromium resolves `bocken.org` to the stand-in, for pages and service workers
alike, so no test reaches the real site. Recipe photos are a one-pixel image.

## Service worker (`pwa/`)

The `pwa` project fakes the installed app with `asInstalledApp()` (or a stub
`window.__TAURI__`) and gives each test its own server on its own port
(`helpers/pwa.ts`), which it can stop or replace for real. Go offline with
`goOffline()`, not just `app.stop()`: the browser's HTTP cache holds the hashed
chunks too, and would hide that the worker has lost them.

`app.deploy('build-next')` serves the "next deploy": all chunks renamed, a new
version, and one static file changed and one removed. It is derived from the same
build, so it doesn't cover code that changed behaviour between two versions, or
chunks being split differently. Nor does any of this cover the native side of the
Android app.

## The Android app (`tests/android/`)

`pnpm test:android:e2e` builds the app against the test server (the release build,
shrunk like the one that ships, with web view debugging let in), starts an emulator
and drives the real app: Playwright the page in its web view, `adb` the rest (GPS,
killing the process, screen, notifications). `SHOW=1` opens the phone's window,
`KEEP_UP=1` leaves it running, `E2E_REUSE_BUILD=1` skips both builds. It needs the
packages `android-emulator` and `android-google-apis-x86-64-system-image`.

Use the `phone` fixture (`tests/android/phone.ts`). The phone has no name lookup, so
that it can't reach the real bocken.org; map tiles fail. Before a test kills the app
it calls `phone.loginSaved()`: the web view writes a login to disk only after some
20 s. An `ERR_CONNECTION_REFUSED` on a page usually means logged out, as the login
server can't be reached from the phone. A failed test leaves `phone.png` and `phone.log` in
`test-results/android/`. Not covered: GrapheneOS and its web engine, real GPS, the
step sensor (the emulator has none) and whether speech is actually heard.

## Data strategy

`clone-dev.mjs` copies **non-personal content** (recipes, to-try, shopping
categories, nutrition overwrites, exchange rates) from the local dev Mongo for
realistic volume/variety. Personal domains (payments, fitness, tasks, period,
measurements) are **not** cloned — they belong to real accounts; the e2e suite
owns those via fixtures on the `e2e_*` users instead. `seed.mjs` then upserts a
handful of guaranteed recipe fixtures (e.g. `schokokuchen`, `gugelhupf`) that
specific tests assert on, without wiping the cloned data. Options:

```bash
E2E_CLONE_COLLECTIONS=recipes,exchangerates pnpm e2e:seed  # narrow the clone
E2E_CLONE_OFF=5000 pnpm e2e:seed                           # sample OpenFoodFacts
```

If the dev DB is unreachable (e.g. CI), the clone is skipped and the overlay
alone still yields a working DB.

## Notes for writing tests

- Prefer stable ids / `aria-label` / roles over translated visible text (UI is de/en/la).
- SSR renders immediately but Svelte attaches handlers on hydration — use
  `gotoHydrated(page, url)` (`helpers/nav.ts`) before the first interaction, or a
  click may be a silent no-op.
- For API calls that change something, import `test` from `helpers/api.ts` (or pass
  `SAME_ORIGIN`). Without an `Origin` header the build refuses a `DELETE` or a form
  `POST` with 403; `vite dev` lets it through.
- Recipe card names live in the link's `aria-label`, not a text node.
- Skip capabilities headless Chromium can't provide (GPS/Tauri workouts, the pose
  camera, barcode scanning) or mock their endpoints.
- The suite is fully parallel, tests within a file included. Tests that change the
  same record (a fixture recipe, a user's reading plan, a shared setting) need
  `test.describe.configure({ mode: 'default' })` to run in order. Files that drive
  `e2e_fitness`'s one active workout belong in `ACTIVE_WORKOUT_SPECS` in
  `playwright.config.ts`, a project that runs them one at a time.
- Delete what a test logs, and count "one fewer" rather than "none": a day or a
  list can already hold the same item.

## Permission matrix

`permissions/matrix.spec.ts` checks every gated route with the right group, a
different group, no groups and logged out (login-only routes: any user vs
logged out; owner-only routes: `full` and `none` must both get 403, since no e2e
user is the owner). For every path that `src/hooks.server.ts` gates itself it
also pins the **exact** anonymous answer — pages `303` to
`/login?callbackUrl=<encoded path+query>`, APIs `401` — through a small mirror
of the hook's prefix list (`HOOK_PAGE_PREFIXES` / `HOOK_API_PREFIXES`). Update
that mirror in the same change when a gate is added, removed or re-scoped.

## Page-HTML snapshots (refactor safety net)

`snapshots/html.snap.ts` loads a fixed list of pages per role (public faith,
hikes and recipe pages anonymously; the recipe editors, cospend, fitness and
tasks as their roles), serialises the hydrated DOM into a normalised
one-node-per-line text (sorted attributes and classes; Svelte `svelte-xxxx`
hashes, asset hashes, UUIDs/ObjectIds, ISO wall-clock times and today's date
scrubbed; scripts/styles dropped; form values included) and compares it with
`toMatchSnapshot`. It is **opt-in**: the `html-snapshots` Playwright project only
exists when `HTML_SNAPSHOT=1`, so the normal suite never runs it. Baselines go to
the gitignored `tests/e2e/.tmp/html-snapshots/<role>/<page>.html`.

Record a baseline before a refactor, compare after — same day, same stack. The
harness (and the `playwright.config.ts` project) must already be in the tree on
the "before" side, so commit it before starting the refactor:

```bash
pnpm e2e:up                                            # fresh stack: clone + seed
# on the pre-refactor commit:
HTML_SNAPSHOT=1 pnpm exec playwright test --project=html-snapshots --update-snapshots
# apply / check out the refactor, then:
HTML_SNAPSHOT=1 pnpm exec playwright test --project=html-snapshots   # diffs = markup changes
pnpm e2e:down
```

A single page: append its title filter, e.g. `-g "/rezepte/add"`.

Run it on a freshly seeded stack and don't run the rest of the suite in between:
other specs create fitness/task/cospend data that shows up in those pages. The
cloned dev content also feeds the recipe pages, so a baseline is only valid
against the same clone. Legitimately volatile regions (e.g. the random recipe
hero) are masked per URL via `mask: [selectors]` in the page list — add a mask
there rather than loosening the global normalisation.

## Recipe form payload

`recipes/form-payload.spec.ts` submits `/rezepte/add` and
`/rezepte/edit/hefezopf`, catches the form POST in the browser and aborts it
(nothing is written), then asserts the exact set of posted field names inline
(guarding a future merge of the two editors). The normalised values are also
snapshotted once a baseline exists — record it with
`pnpm exec playwright test recipes/form-payload --update-snapshots` and commit
`recipes/form-payload.spec.ts-snapshots/`; without a baseline the value check is
skipped (annotated), not failed.
