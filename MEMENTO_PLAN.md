# `/memento` Implementation Plan

A private memory aid for business associations: who someone is, how I know them,
what happened between us. Contacts are the focus; companies are real records but
stay in the background. Not a CRM — no pipeline, no outreach automation.

**Multi-user by design.** Access is the Authentik group `memento_users`, like every
other gated area. Every record, file, setting and index is per user from day one.
**Nothing is ever visible to another user unless its owner explicitly shares it**
(see §12). Adding a user = adding them to the group; no migration.

## 0. Mandatory tooling

Before writing any `.svelte` code: Svelte MCP `list-sections` → `get-documentation`
for the relevant sections, and run `svelte-autofixer` on every component until clean
(project rule per `CLAUDE.md`).

---

## 1. Feature spec

### Contacts (primary record)
- Identity: name, aliases/nicknames, pronunciation hint.
- **Photos: multiple per contact, exactly one primary** (used in lists + cheat sheet).
- Employment history linked to companies: role, company, from–to (open `to` = current).
- Channels (optional): email, phone, URLs, address. LinkedIn URL as its own field.
- How we met: place, occasion, date (fuzzy), introduced by (contact).
- Preset attributes (all filterable): relationship type, closeness (1–5), status
  (active / dormant / lost touch), location (city/country), nationality, languages.
- Appearance: structured (age range, height, build, hair, eyes, glasses, facial hair)
  + free-text "recognise by".
- User-defined custom attributes (text / select / multiselect).
- Free tags, markdown notes.
- Links to other contacts (works with, reports to ↔ manages, partner of, introduced).
- Dates to remember: birthday, anniversaries.
- Archive, delete, merge duplicates.

### Companies (second-class in UI, first-class in data)
- Thin record: name, aliases, optional logo/website/industry/location, notes, tags.
- Pick-or-create on the contact form (inline, no separate form).
- Company page reached only by clicking a company name: current people, former
  people, events involving anyone there, notes.
- Filters "works at" / "worked at". Merge companies.
- Out of scope: hierarchies, deals, company follow-ups/nudges, companies as a
  primary nav view.

### Projects (first-class; for "who worked on SBB / who did IAM")
- `MementoProject`: name, aliases (code names), client → Company (typed
  name matched or created), topics (free list, normalised like tags,
  autocompleted from topics in use), period (fuzzy), status
  (proposal/active/done/lost), location, notes, and **my own part**
  (`me: { involved, role }`; I am not a contact).
- Membership lives on the contact (`projects[]: { projectId, role, side }`,
  side = firm/client/partner), the same way jobs do. One project holds my
  colleagues and the client's people. Contact form: type a project name,
  existing matched, new created; side defaults to client when the person
  currently works at the project's client.
- Events may link a project (`projectId`).
- Search: project names, aliases, topics, roles and client names/aliases are
  a `projects` field (boost 3). Facets: client, topic, project, side — all
  must hold on the **same** project ("colleagues who did IAM at SBB").
- Pages: `/memento/projects` (grouped by client, faces per project, inline
  create), `/memento/projects/[id]` (team by side, events, edit/delete),
  company page lists "projects for this client", contact cheat sheet lists
  projects. Deleting a project removes memberships and event links only;
  deleting a company clears projects' client.

### Events
- Title, description, type (meeting, call, meal, conference, deal, gift, favour,
  milestone), location, optional company, tags, photos.
- Optional fuzzy date: exact day / month / year / range.
- One event ↔ many contacts. Per-contact timeline (dated chronological, undated pile).
- Quick-add: one line now, enrich later.

### Follow-ups (Memento-only, not the /tasks feature)
- Small todo on a contact, optionally tied to an event. Optional due date, open/done,
  optional completion note.
- Follow-ups list: overdue / upcoming / no date; filter by contact + tag.
- Shown on cheat sheet + timeline. "+ follow-up" from the event form.
- Completing can optionally log an event.

### Search
- Fuzzy full-text over names, aliases, notes, appearance, events, companies, places.
- Combinable facets: tags (AND/OR/NOT), every preset + custom attribute, works/worked
  at, event date range, event type, introduced by, last-contact age.
- Hits show why they matched (snippet). Saved searches / smart lists.

### Recall
- Cheat sheet: primary photo, recognise-by line, current role, how we met, last 3
  events, open follow-ups, key notes.
- Last-contact indicator. Upcoming: birthdays, anniversaries, due follow-ups.

### Reconnect nudges
- Global on/off + per-contact on/off.
- **Interval defaults by closeness, overridable per contact:**

  | Closeness | Default interval |
  |---|---|
  | 5 | 2 months |
  | 4 | 3 months |
  | 3 | 6 months |
  | 2 | 9 months |
  | 1 / unset | 12 months |

  The table itself is editable in settings.
- Passive "time to reconnect" list + push (separate switches for reconnect,
  follow-ups, dates). Actions: snooze, "logged it".

### Capture / import / export
- Mobile-first quick capture. Business-card OCR → prefilled form.
- LinkedIn import (see §6). vCard import/export, CSV/JSON export (JSON = backup).
- Readable offline.

### Out of scope
Email/calendar sync, server-side profile scraping, mass mailing, collaborative
editing of a shared record (sharing is read-only, see §12).

---

## 2. Routing & access

- Gate in `hooks.server.ts` `GATES`, same pattern as tasks/cospend:
  `{ match: under('/memento', '/api/memento'), api: under('/api/memento'),
     allowed: inGroup('memento_users') }`. API handlers re-check with
  `requireGroup(locals, 'memento_users')`.
- `memento_users` registered in `#lib/server/groups.ts` (label "Memento").
- The homepage card on `/` is rendered **only** for members of `memento_users`.
- The gate only decides *who may use Memento*. It never decides *whose data* —
  that is the per-user scoping below, enforced on every query.
- One slug for both languages ("memento" is the same word); UI strings via `#lib/i18n`.

### Per-user isolation (hard rule)
- Every Memento document has `createdBy: <nickname>` (repo convention, so
  `findOwnedOr404` from `#lib/server/ownedResource.ts` works as-is), indexed first in
  every compound index.
- All data access goes through one module, `#lib/server/memento/repo.ts`, whose
  functions take the session nickname and inject `{ createdBy }` into every filter,
  update and aggregate `$match`. Route handlers never call the models directly.
- **Cross-references are owner-checked on write**: a contact's `companyId`, an
  event's `contactIds`, a follow-up's `contactId`, a link's `a`/`b`, `introducedBy`
  must all belong to the same user, or the write is rejected (400). This stops one
  user attaching another user's ids.
- Foreign or unknown ids answer **404, never 403**, so existence doesn't leak.
- Uniqueness is per user: `{ createdBy, linkedinUrl }` unique sparse, company name
  matching per user, etc. Two users can both have "Anna Meier" and "Roche".
- **Companies are per user too** — no global company directory (it would leak who
  knows whom).

| Route | Purpose |
|---|---|
| `/memento` | Search + facets + results; "Upcoming" panel |
| `/memento/new` | Quick-add → expandable full form (accepts `?prefill=`) |
| `/memento/c/[id]` | Cheat sheet + timeline |
| `/memento/c/[id]/edit` | Full contact form |
| `/memento/companies/[id]` | Company page |
| `/memento/follow-ups` | Open follow-ups |
| `/memento/reconnect` | Contacts due a nudge |
| `/memento/import` | LinkedIn CSV / vCard wizard |
| `/memento/share` | PWA share-target receiver |
| `/memento/settings` | Custom attributes, nudge intervals, notification switches, bookmarklet |

## 3. Data model (Mongoose, `src/models/`)

```ts
FuzzyDate = { precision: 'day'|'month'|'year'|'range', start: Date, end: Date }
// "March 2025" → start 2025-03-01, end 2025-03-31. Range queries = plain comparisons.
```

- **MementoContact**: `name{given,family,display}`, `aliases[]`, `pronunciation`,
  `photos[{file,caption,isPrimary,sourceEventId?}]`,
  `employment[{companyId,role,from?,to?}]`, `channels[{kind,value,label}]`,
  `linkedinUrl` (normalised, unique sparse — import dedupe key),
  `met{date?,place,occasion,introducedBy?}`, `relationshipType`, `closeness`,
  `status`, `location{city,country}`, `nationality[]`, `languages[]`,
  `appearance{ageRange,height,build,hair,eyes,glasses,facialHair,recogniseBy}`,
  `custom[{defId,value}]`, `tags[]`, `notes`,
  `dates[{kind,label,month,day,year?}]`,
  `nudge{enabled=true,intervalDays?,snoozedUntil?}`,
  `lastContactAt` (denormalised, recomputed on event change), `archived`,
  `source{kind,importedAt}`.
- **MementoCompany**: `name`, `aliases[]`, `logo?`, `website?`, `industry?`,
  `location?`, `notes`, `tags[]`.
- **MementoEvent**: `title`, `type`, `description`, `date?`, `location`,
  `companyId?`, `contactIds[]` (indexed), `tags[]`, `photos[]`.
- **MementoLink**: `{a, b, kind}` — stored once, rendered on both sides with inverse labels.
- **MementoFollowUp**: `contactId`, `eventId?`, `title`, `note`, `due?`, `doneAt?`,
  `completionNote?`.
- **MementoAttributeDef**: `{label, kind: text|select|multiselect, options[]}`.
- **MementoSavedSearch**: `{name, query}` (URL query string).
- **MementoSettings** (one per user): `nudges{enabled, intervalByCloseness{1..5}}`,
  `push{reconnect, followUps, dates}`.
- **PushSubscription** (generic, reusable by other features, per user) +
  **NotificationLog** (dedupe, per user).
- **MementoShare** — see §12.

All of the above carry `createdBy`. Custom attribute definitions, saved searches,
settings, tags and the closeness table are per user — one user's attributes never
appear in another's UI.

## 4. Search

- Dataset is small (≤ a few thousand) → **client-side search** with a small in-house
  scorer (`#lib/memento/search.ts`: diacritic-folded tokens, prefix + edit-distance
  fuzzy matching, field boosts, matched-field snippets). No new dependency.
- `/api/memento/index` returns one compact flattened payload (contacts with company
  names, events, appearance) **of the requesting user only**, ETag-cached with
  `Cache-Control: private` and `Vary: Cookie`. Instant as-you-type, works offline.
- Records shared *with* me (§12) come in a separate `shared` section of the payload,
  marked with the sharer, so they can be searched but never mix into my own data.
- Boosts: name/aliases > company > tags > appearance/notes > event text.
- Facets = array filters on the loaded payload. Fuzzy-date filters use **overlap**
  (`start ≤ to && end ≥ from`), so "2025" matches "March 2025".
- Filter state in the URL (like `HikesFilterBar` / `CospendFilterBar`).

## 5. Photos

- Stored in `$IMAGE_DIR/memento/<nickname>/` with random (unguessable) filenames —
  **not** the public static path receipts use. Served via
  `/api/memento/photos/[file]`, which looks the file up in the requesting user's own
  contacts/events (or in a share granted to them) before streaming it; otherwise 404.
- sharp → WebP + thumb; HEIC via the system-libvips setup. **Strip EXIF (GPS).**
- Gallery with "Set as primary"; first upload becomes primary.
- Phase 3 stretch: crop a face from an event group photo into a contact
  (`sourceEventId`).

## 6. LinkedIn import

LinkedIn offers no API for other people's profiles and server-side fetches hit the
authwall (and ToS), so all paths use data LinkedIn gives *me* or my own browser.

### A. Bulk — official data export (`Connections.csv`)
- Settings → Data privacy → Get a copy of your data → Connections.
- Columns: First Name, Last Name, URL, Email Address, Company, Position, Connected On.
  Parser skips the "Notes:" preamble above the header row.
- Wizard: upload → **preview diff** (new / matches existing by URL, else name+company /
  changed) → create / merge / skip per row → confirm.
- On create: company matched by name/alias or created; current employment entry;
  `met.date` = Connected On (day precision, occasion "Connected on LinkedIn"); tag
  `linkedin`.
- **Idempotent re-import with job-change detection**: differing company/position
  closes the current employment (`to` ≈ import date) and opens a new one.

### B. Quick-add a single person
1. **Share from the LinkedIn app** → PWA manifest `share_target` → `/memento/share`.
2. **Paste profile URL** into quick-add.
3. **Scan their LinkedIn QR** at an event (QR = profile URL).

All three: normalise URL → dedupe check ("Already in Memento: …") → otherwise prefill
URL + name guess (share text / slug), offer today + current location as "how we met".

### C. Bookmarklet (kept, optional)
- Installed from `/memento/settings`. Runs in my logged-in browser on a LinkedIn
  profile page, reads name, headline, current position/company and profile URL from
  the DOM, opens `/memento/new?prefill=<base64 json>`.
- No server-side scraping. DOM is brittle: selectors live in one small, versioned
  script; on failure it falls back to sending just the URL + page title (still useful).
- `/memento/new` validates/sanitises `prefill` and always shows the form for
  confirmation — never auto-saves.

### vCard
Same preview/merge wizard for import; export vCard 4.0, CSV, JSON (full backup).

## 7. Business-card OCR (phase 3)

- `/api/memento/ocr` (behind the Memento gate) → existing PP-OCR service
  (`OCR_SERVICE_URL`).
- Regex for email / phone / URL / LinkedIn URL; name + company from line size/position.
- Optional: local Ollama (`#lib/server/ai/ollama.ts`) structures messy cards. Stays local.
- Always confirm; card image saved as a non-primary photo.

## 8. Nudges & push (phase 3)

No web push infra exists yet. Add:
- `web-push` + VAPID keys in `.env`; `PushSubscription` model.
- `push` + `notificationclick` handlers in `service-worker.ts`; subscribe in settings.
- Daily `node-cron` job 08:00 Europe/Zurich (pattern from `scheduler.ts`), which
  loops over users and builds each digest from that user's data only, sent only to
  that user's subscriptions. Shared records never trigger the recipient's nudges.

A contact is **due** when: global nudges on, contact `nudge.enabled`, not archived,
not snoozed, and `(lastContactAt ?? met.date.end ?? createdAt) + interval < now`,
where `interval = contact.nudge.intervalDays ?? settings.intervalByCloseness[closeness ?? 1]`.

Also: follow-ups due/overdue, birthdays/anniversaries within N days.
**One digest notification per day**, deduped via `NotificationLog`. Actions: Snooze 1
month, Logged it (→ quick-add event). `/memento/reconnect` works regardless of push.

## 9. Offline (phase 3)

- Search payload + primary thumbs cached in IndexedDB (`src/lib/offline/db.ts`).
- Memento shells precached (like fitness shells).
- Offline quick-adds queued + synced (pattern from `fitnessQueue.ts`).

## 10. Tests

- **Unit (vitest)**: LinkedIn CSV parser (preamble, job-change detection), fuzzy-date
  parse + overlap, due-calculation (closeness defaults + override + snooze), dedupe
  matching, vCard round-trip, bookmarklet `prefill` sanitising.
- **E2E (`tests/e2e/memento/`)**: create → fuzzy search + facet → cheat sheet → delete;
  event linked to 2 contacts; follow-up round-trip; LinkedIn CSV fixture import →
  re-import with changed job → history check → cleanup; share-target / `?prefill=` flow.
- **Unit**: `repo.ts` scoping — every exported function rejects/ignores a foreign
  `createdBy`; cross-reference writes with another user's ids are refused.
- **Permission matrix**: `/memento` + `/api/memento` with a `memento_users` member,
  a user in a different group, a user with no groups, and logged-out.
- **Isolation e2e** (two `memento_users` members, `full` and `anna`): user A creates a contact/company/event/photo; as
  user B, the index payload, search, detail pages, API by id, photo URL and export
  all show nothing / 404. Then A shares the contact with B → B sees exactly the
  shared fields under "Shared with me"; A revokes → gone again.

## 11. Phases

1. **Core** — models, gate + per-user `repo.ts` scoping, contact/company/event CRUD,
   photos (multi + primary), cheat sheet + timeline, client-side search + facets,
   custom attributes, isolation tests.
2. **Capture** — follow-ups + Upcoming panel, LinkedIn CSV import, quick-add via
   share/URL/QR, bookmarklet, vCard/JSON import/export, saved searches.
3. **Recall** — web push + nudges (closeness intervals, toggles), business-card OCR,
   offline, event-photo face crops.
4. **Sharing** (§12) — once a second user is in `memento_users`.

## 12. Sharing between users (explicit only)

Default: nothing is shared, ever. Sharing is a deliberate act by the owner.

- **What can be shared**: a single contact (optionally with chosen events), or a
  company card. No "share everything", no automatic sharing via a common company,
  event or tag.
- **Field-level choice** in the share dialog. Defaults on: name, photo (primary),
  current role/company, channels. Defaults **off**, opt-in per share: notes,
  appearance, other photos, events, follow-ups, links to other contacts, how we met.
  Linked records (e.g. the introducer) are never pulled in implicitly — shown only as
  a name if the field is enabled.
- **Read-only, live view**: the recipient sees the owner's current data for the shared
  fields, in a separate "Shared with me" section, labelled with the sharer.
- **Copy to my Memento**: the recipient can snapshot it into their own contact (then
  fully theirs, no further link). Nothing flows back to the owner.
- **Revocable** any time; the owner sees a list of everything they've shared and with
  whom. Revoking removes the live view (copies already made stay with the recipient —
  stated in the dialog).
- Recipient picker only lists other Memento users; sharing to a non-user isn't possible.
- Model: **MementoShare** `{ createdBy (owner), recipient, resourceType:
  contact|company, resourceId, fields[], eventIds[], createdAt, revokedAt? }`. Every
  read of a shared record goes through `repo.ts`, which checks an active share and
  projects only `fields`.

## Status

**Phase 1 — built (2.160.0).** Gate (`memento_users`) + homepage card for members
only; models; `repo.ts` per-user scoping with owner-checked cross-references;
contact / company / event / custom-attribute CRUD; private photos (multiple,
one primary, EXIF stripped); cheat sheet + timeline; company page; client-side
fuzzy search + facets with URL state; unit tests (`src/lib/memento/*.test.ts`);
e2e `tests/e2e/memento/{memento,isolation}.spec.ts`; permission-matrix entries.

**Phase 1.5 — projects (see §1 Projects).** Model, repo, `/api/memento/projects`,
pages, search fields + facets, unit tests, e2e `tests/e2e/memento/projects.spec.ts`,
isolation + permission-matrix entries.

**Query language + tag colours.** The search box speaks a query language
(`src/lib/memento/query.ts`, grammar in its header): fuzzy free words,
`"phrases"`, `field:value` for ~26 fields plus custom attributes by slug
(German aliases, enum labels in either language), `#tag`, comma lists,
`-`/NOT, OR/`|`, brackets, `> >= < <=` on closeness and dates, dates as
year/month/day/`a..b`, durations as "ago" (`last>6m`), `has:`/`is:` flags.
Project fields in one AND group hold on the same project; next to `type:`,
`when:`/`event:` hold on the same event. Unknown fields are reported and
searched as text. `QueryInput.svelte`: syntax-highlighted input, caret-aware
autocomplete (fields, then values from my own data; Tab/Enter), warnings and
a clickable cheat sheet. Tags and topics get a colour from their name
(`tagHue`, OKLCH via `.hued`), everywhere incl. chips and suggestions; tag
entry is chips with autocomplete.

**Companies list + pictures.** `/memento/companies` (nav entry): A–Z grid
of company prints (logo or initials, name, industry), filter box, inline
create. Companies hold three pictures — `image` (cover, shown as a banner),
`icon` (logo for light backgrounds) and `iconDark` (optional) — uploaded via
`POST /api/memento/companies/[id]/media` (`slot`), removed via
`DELETE …/media/[slot]`. Logos are re-encoded to ≤256 px webp with alpha
(SVG accepted and rasterised, never served as markup) and served through the
same owner-checked photo endpoint. `CompanyMark` shows the logo next to the
company name everywhere (job lines, cards, project clients, events, search
suggestions), picking the dark logo on dark pages after mount. Tag entry
shows tags in use as coloured pills with counts (recipe-rail style).

**Query language everywhere + events pages.** The engine is generic
(`query.ts`: parser, evaluator over a `Subject` of per-field text/tags/
enums/numbers/dates/flags and scoped rows); each list has a schema
(`schemas.ts`): people, companies (`people:`, `industry:`, `has:logo`, project
scope `topic:`+`status:`), projects (member scope `member:`+`side:`+`role:`,
`period:`, `is:me`), events (`with:`, `type:`, `when:`, `place:`,
`company:`, `project:`, `client:`). `me`/`ich` as a person value means me:
`member:me role:lead`; on events `with:me` always holds (they're my log).
`/memento/events` is a year timeline with the query box and inline create;
`/memento/events/[id]` shows the event, links and participants, with edit and
delete. Event titles on contact, company and project pages link there.

**Org charts.** A reporting line lives on a job (`employment[].reportsTo`,
`dottedTo[]`, `level` ∈ exec/head/director/manager/specialist), so it's per
company and keeps its history when someone moves. Peers are derived (same
manager, same company), never stored. Placeholders (`stub: true`) stand in
for people known of but not met: dashed cards, off the face wall (unless
`is:stub`), no reconnect nudges; typing an unknown manager name creates one.
The server refuses self-lines, foreign ids and solid-line cycles
(`assertNoCycle`); deleting a person clears lines to them. UI: company page
org chart (`OrgChart.svelte`, nested lists with CSS connectors, folding big
branches) with an edit mode (`PATCH /api/memento/companies/[id]/org`) and
"add placeholder"; contact page "Reporting" (manager, peers, reports, chain,
dotted lines); job rows in the contact form set line, level and dotted lines.
Query: `reports:`, `under:`, `peer:`, `dotted:`, `level:`, `is:stub`.
Logic in `src/lib/memento/org.ts`.

**Recall pieces.** Connections (`links[]` on a contact: works with /
partner / family / friend / other + note; stored once, shown on both;
`linked:` in search). Event photos (gallery on the event page, private like
contact photos). Notes render as light Markdown (`markdown.ts`: everything
escaped first, then a few tags; links only http(s)/mailto/tel). Upcoming
panel on `/memento` (yearly dates in the next 30 days; reconnect list, most
overdue first). Reconnect: per-user settings (`MementoSettings`: global
switch, closeness → interval table, shown in months), snooze (`nudge.
snoozedUntil`), "was in touch" logs a check-in event that resets the clock.

**Phase 2 (capture), part 1.** Follow-ups (`MementoFollowUp`: title, people,
optional event and due date; round tick box, ticking off offers "log it as
an event"; on Coming up grouped overdue / upcoming / no date, on the person
and the event page; `has:followup`). Quick add on `/memento/new`: paste a
LinkedIn link, scan a LinkedIn QR (`QrScanner`, native BarcodeDetector or the
ZXing wasm the food scanner ships), PWA share target (`manifest.json` →
`/memento/new?title&text&url`), bookmarklet in settings (reads name + headline
from the open profile page); `quickadd.ts` parses all of it, an existing
LinkedIn profile opens that person instead. vCard (`vcard.ts`): export all /
one (3.0), import 2.1/3.0/4.0 incl. quoted-printable with a preview that marks
likely duplicates. Nothing is ever fetched from LinkedIn.

**Phase 3, part 1.** Offline reading, opt-in per device (Settings →
Offline): the app creates an empty `memento-offline-v1` cache as the switch,
and the service worker caches Memento pages, `__data.json` and photos only
while it exists. Each online visit (at most hourly) precaches the lists,
every person / company / project / event and the photo thumbnails;
switching off deletes all of it. Offline banner in the layout. Faces from
event photos: drag a square on a photo, pick the person, the server crops the
original into a new photo for them (main photo optionally).

**Demo data:** `scripts/memento-demo.mjs` fills a user's Memento with fictional
people, companies (with invented monogram logos and covers), projects and
events (all flagged `demo: true`; reruns
replace them, `--remove` deletes them, real records are never touched):
`set -a; . ./.env; set +a; node scripts/memento-demo.mjs [--user alexander] [--remove]`.

Moved from phase 1 to phase 2: contact↔contact links (`MementoLink`; only
"introduced by" exists so far), merging duplicate contacts/companies, event photos.

## Client research & news (R1–R3 done)

Watched companies (`newsWatch`: auto = client of an active/proposed project,
on, off) are researched by a bounded pipeline in
`src/lib/server/memento/research/`: queries (name, alias, people with
closeness ≥ 3) → SearXNG JSON + Google News RSS → dedupe (canonical URL,
title overlap) → article text via jsdom (memory only) → one structured
Ollama call per article (classify, relevance, 2-sentence summary, names) →
deterministic name matching → talking points → store summary + link only.
Irrelevant items are kept hidden (`filtered`) for 3 weeks so they aren't
re-read. Budget 40 articles per run, one model call at a time.
Company page: News + watch control + "Research now"; Settings: research
switch/hour/language and the run log.

Server env: `SEARXNG_URL` (JSON format enabled, localhost), `RESEARCH_MODEL`
(default `qwen3.5:9b`), `RESEARCH_DRY_RUN=1` for synthetic sources and a
stand-in model (used by e2e).

R2: hourly cron tick (production only, `research/schedule.ts`) runs users
whose `research.hour` (Zurich time) has come, one after the other. Coming up
→ "Worth mentioning" (new items naming or with a talking point for someone I
know); person page → talking points; search `has:news`, `news:…` on people and
companies.

R3: web push (`web-push`, `MementoPushSubscription`, `push` +
`notificationclick` in the service worker). Settings → "Notifications on this
device" + test. After a nightly run with relevant news: one notification →
Coming up. Server env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT` (`pnpm exec web-push generate-vapid-keys`); without them push
is off.

Next: R4 bounded follow-up searches (the model proposes ≤ 2 extra searches
per company), optional embeddings for dedupe.

## Annual & half-year reports (done)

Rarely in the news, but the best material before a client meeting. Company
page → "Reports": find, add (link to the PDF or the investor page, or upload a
PDF), and the brief of a read one; person page → their talking point and where
the report names them.

- **Finding** (`research/report.ts`, needs SearXNG): `"<co>" Geschäftsbericht
  <year>` / `annual report <year> pdf`; hits scored in code (`reportText.ts`:
  PDF, company's own domain, right year, not a compensation/sustainability
  part, not a half-year report). Nightly in season (Feb–Jun annual of last
  year, Aug–Oct half-year), at most weekly per watched company
  (`MementoCompany.reportCheckedAt`). A found report is only **suggested**
  (push "New annual report") and read after "Read it"; "Not this one" is
  remembered.
- **Reading** (map → reduce, ~15 calls, a few minutes): `unpdf` text per page →
  pages scored by topic keywords (letter, figures, strategy, outlook, IT /
  security / IAM + the client's project topics, risks, board) → ≤ 10 sections,
  one call each with a verbatim quote per fact → **quote checked against the
  page** (spaces/hyphenation ignored), figure digits must be on that page,
  board names too; otherwise dropped → one call writes the summary and picks
  facts by id (can't add any) → talking points for people named in it / closest
  there. Contacts at the company named anywhere in the report are found in code.
- **Stored**: summary + facts with page numbers (`MementoReport`); an uploaded
  PDF privately under `$IMAGE_DIR/memento/<user>/reports/`, served only via
  `/api/memento/reports/[id]/pdf`. A found report's PDF is not kept, only its
  link (page links use `#page=N`).
- Tried on the real `qwen3.5:9b`: right pages, no invented numbers; ~70 s for
  3 sections. Uploads up to 80 MB: adapter-node `BODY_SIZE_LIMIT` and nginx
  `client_max_body_size` must allow it.

## TODO (deferred)

- [ ] **Native notifications in the Tauri Android app.** Web push works in the browser
  and installed PWA but not inside the Tauri WebView. Needs a native path (FCM or a
  local-notification plugin fed by a periodic sync) for the Memento digest. Touches
  `src-tauri/` → bump Tauri app version when done.
