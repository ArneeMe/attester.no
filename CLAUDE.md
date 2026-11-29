# Notes for AI assistants

This file exists so you don't accidentally "clean up" the things that
make the system work. Read it before touching certificate verification,
data retention, or the legacy `/verify` route.

Companion docs (read as needed):

- `docs/ARCHITECTURE.md` — system map: stack, data model, the three core
  flows, security model, and things that look wrong but are deliberate.
- `docs/DEVELOPMENT.md` — commands, verification checklist, conventions
  (strings/i18n pattern, API route pattern, migrations workflow, test
  placement), and the gotchas that have cost real time.
- `docs/API.md` — the `/v1` API every client uses, written for whoever builds
  a client (the mobile app first).
- `docs/ROADMAP.md` — parked work with the reasoning captured, so options
  don't get re-litigated or rebuilt by accident.
- `docs/IDEAS.md` — feature ideas not built yet, with the open questions, so
  they get built deliberately instead of guessed at.
- `docs/SEO.md` — how the site gets found, and the owner actions that matter
  more than the code.

Keep every one of these documents truthful in the SAME commit as any change
that affects what they say. A doc that describes a superseded model is worse than
no doc: it is actively misleading, and this repo has already shipped copy
that told users something false because the docs lagged the code.

## How this repo is worked

- **Comments: few or none.** Explain only what is genuinely surprising —
  never what the code already says. Reasoning belongs in the commit message,
  where it is read once by someone deciding, not every time by someone
  scrolling. A comment restating its own function is worse than no comment.
- **Small PRs, one squashed commit each, straight to `main`.** The owner has
  allowed them to be merged once the GitHub Actions jobs (ci, api-image,
  stack, e2e) are green. `main` deploys the web app to production on merge,
  so every PR must be shippable alone. The API follows a few minutes later:
  CI publishes its image to GHCR and the server pulls it (DEVELOPMENT.md
  "Deploy checklist"). A PR that needs a migration must say so, because the
  owner runs it in Hasura before merging.
- **Iterate.** Ship a step, look at it, decide the next one. Do not batch
  several steps into one branch because they are related.
- **Hygiene-only PRs get closed unreviewed.** Fold small fixes into whatever
  larger change already touches those files, or leave them.

## Security model: the hash IS the certificate

The point of attester.no is to prove a certificate exists without storing
what it says.

Data flow:

1. A volunteer submits their info via the public form (`/org/<slug>`).
2. An admin reviews the submission and clicks "Generer PDF". The server
   renders the PDF from the submission it already holds and returns it. The
   PDF contains a QR code pointing to
   `/org/<slug>/verify?t=<template_id>&id=<vol_id>&name=&group=&...`.
   The rendered PDF is returned to the caller and never stored.
3. The server stores ONLY: `cert_id`, `hash(URL params)`, `template_id`,
   `organization_id`, `created_at`. Never the name, dates, group, role, or
   any other identifying field.
4. Issuance stamps `submissions.issued_at`. A sweep deletes the row
   `ISSUED_RETENTION_HOURS` after that stamp. Submissions that were never
   issued are never swept (see "Volunteer deletion" below).
5. To verify: anyone with the QR code opens the URL. The verify page
   recomputes the canonical hash from the URL params, fetches the stored
   hash from the API, compares them.

**Consequence:** if the database is leaked, no personal data leaks. The
server cannot answer "what was on Ola Nordmann's certificate" because it
doesn't know who Ola Nordmann is or what was attested. Only the bearer of
the printed PDF (or its QR URL) has that information.

### What this rules out

Do NOT add any of the following:

- Logging or audit columns that contain volunteer fields (name, group,
  dates, role, etc.).
- A "snapshot the cert data onto the certificate row" mechanism — this
  defeats the entire privacy design.
- A background job that reads certificate data and does anything with it.
- Storing a rendered PDF, or logging anything from a submission. The server
  renders certificates, so volunteer fields pass through its memory. They
  must not reach a log line, an error message or a table.
- Any feature that re-derives "who was this cert about" from server state
  alone.

What IS acceptable:

- An audit log row recording "user X issued cert &lt;id&gt; at time T"
  with no payload describing what the cert says. Low priority, but allowed.
- An outbox row saying "organisation X has something waiting" (`notices`).
  It holds no submission id and no recipient address.
- A delivery row saying "the certificate for submission id X was sent via
  Digipost at time T" (`deliveries`). See "Digipost delivery" below.
- An error row saying "this code path failed N times" (`platform_errors`).
  See "Logs and errors" below.
- A count row saying "route pattern X answered N times with status class Y
  on day D" (`request_stats`). Never a path, a caller or anything per person.

### The volunteer's status link

A volunteer can follow their request and remind the organisation, without an
account and without the platform learning who they are. Keep it that way:

- **The link is the only key, and the server does not hold it.** A random
  token is returned once, when the submission is made. Only its SHA-256 is
  stored (`submissions.status_token_hash`). A copy of the database can
  neither look a request up nor send a reminder.
- **The token travels after the `#` and in request bodies, never in a path
  or a query.** Browsers do not send the fragment, so it stays out of logs,
  proxies and the Referer header. Do not move it into the URL.
- **The status answer is dates only.** Never return a name, a field or the
  submission id from `POST /org/:slug/status`.
- **"Not found" must not say why.** A wrong link, a deleted request and
  another organisation's request get the same answer. The token dies with
  the submission, so nothing remains to tell them apart, and nothing should
  be added to do so.
- **A reminder is the ordinary notice.** It queues "something is waiting"
  for the organisation and names nobody. It is bounded per request (not in
  the first three days, weekly at most, three in all) and by the outbox's
  own limit per organisation.

### Logs and errors

The platform records its own failures and nothing about the people who hit
them. This is a deliberate choice of the owner: full control, no tracking.

- **Never call `console.*` in `apps/api`.** Use `log()` (`lib/log.ts`) for an
  event and `reportError()` (`errors/report.ts`) for a failure. They are the
  only two ways anything is written down.
- **Free text is scrubbed before it is kept** (`scrub()` in `lib/log.ts`):
  the query and fragment of any link (on the verify page the query is the
  certificate), quoted text in any kind of quotes, emails, uuids and digit
  runs go. Error messages from Hasura, a
  JSON parser or a provider can quote the value that caused them. Never log
  or store an error message that has not been through `scrub()`.
- **A log line or error row must not identify a caller.** No IP, no user
  agent, no user id, no request body, no query string. The route is the
  pattern (`/org/:slug/submissions`), never the path, so no slug or id.
- **No third-party tracker.** Errors live in our own Postgres and logs go to
  stdout. Do not add an SDK that phones home (Sentry SaaS, analytics,
  session replay). A self-hosted collector reading stdout is fine.
- **Reports from the browser carry the kind of page, never the page.** The
  route goes as a pattern and the query string is never sent: on the verify
  page the query is the certificate. `POST /v1/errors` must keep ignoring the
  request's headers, so no IP or user agent can be stored by accident.
- **Do not build this on a host's features.** No Cloudflare Workers Logs or
  Analytics, no platform-specific log API. The rig must move with the code.

### Digipost delivery

An organisation can let volunteers receive the certificate in Digipost. That
needs a fødselsnummer, the most sensitive field this system touches, and a
PDF that waits in a queue while it is sent. Both are deliberate, bounded
exceptions to "the server keeps nothing". These rules keep them bounded:

- **The fødselsnummer is never certificate data.** It travels as its own
  field, lives in `submission_recipients`, and must never be put in
  `submissions.data`. That is what keeps it out of the QR link and the hash.
- **It is sealed.** `apps/api/src/lib/seal.ts` encrypts it with
  `DELIVERY_KEY`, which exists only in the API's environment. A copy of
  the database alone reveals no fødselsnummer and no queued PDF. Without the
  key the Digipost feature is off. Do not add a plaintext fallback.
- **It never reaches a client or a log.** The admin API says only that a
  recipient exists (`has_recipient`). Provider errors are logged by code,
  never by message, because the message can quote the request.
- **It dies with its purpose.** Deleted when Digipost accepts the letter,
  when the organisation loses Digipost, and otherwise with its submission
  (cascade). An unissued submission is never swept, so the sweep deletes
  the number alone after `RECIPIENT_RETENTION_DAYS`. The submission stays
  and the organisation hands the certificate over itself.
- **Only the platform owner grants Digipost.** Every letter goes out in
  attester.no's name and at its cost, so the switch sits behind
  `requirePlatformAdmin`, and `DIGIPOST_DAILY_LIMIT` caps letters per
  organisation per day. Do not move the switch back to the org's admins.
- **A queued PDF is temporary.** `deliveries.payload` holds the sealed PDF
  and recipient only while `status = 'queued'`. A CHECK constraint makes the
  database refuse a payload on a sent or failed row. After
  `DELIVERY_TTL_HOURS` or five attempts the payload is erased whether or not
  the letter went out. The retention sweep does the erasing too, so the limit
  holds with the scheduler off. Deleting a submission cancels its queued
  letter. Do not lengthen this into storage.
- **No print fallback.** The adapter sends no print details, so a person
  without Digipost is refused and the admin hands over the PDF as before.

### Volunteer deletion

The deletion clock starts at **issuance**, not submission. Issuing a
certificate stamps `submissions.issued_at`; a lazy sweep
(`apps/api/src/lib/retention.ts`, window in `packages/shared/src/retention.ts`) then
deletes rows whose `issued_at` is older than `ISSUED_RETENTION_HOURS`. The
sweep runs whenever the submissions API is touched (GET or POST) and on
every scheduled round (`apps/api/src/jobs/scheduled.ts`, every ten minutes
inside the API process). Do not remove the sweep calls from the submissions
GET/POST routes: the scheduler can be switched off (`SCHEDULER=off`) and a
host may put the process to sleep, so the lazy calls are what makes deletion
happen regardless.

**Unissued submissions are never swept.** The `issued_at IS NOT NULL`
guard in the sweep is load-bearing. An earlier version deleted every
submission 24h after *creation*, which meant an org reviewing its queue
weekly lost applications before anyone read them, and the volunteer waited
for a certificate that had been silently deleted. Do NOT "simplify" the
sweep back to a `created_at` comparison. Clearing an unissued submission is
the admin's explicit action — the per-submission "Slett data" button or the
batch one — and a volunteer can ask the org to do it at any time.

The trade-off this accepts (product decision, 2026-08): an org that never
processes its queue accumulates volunteer data indefinitely. That is
deliberate — losing a volunteer's application is worse than holding it
until a human decides — but it means "we don't store personal data for
long" is NOT automatic for unissued rows, and copy must not claim it is.

**Issuing a certificate does NOT immediately delete the submission.** The
window is the point: if a PDF is lost, misprinted, or a mistake is spotted
late, "Generer PDF" can be run again any time before the sweep. The issue
route (`apps/api/src/issuance/issue.ts`) is idempotent per submission
(returns the existing cert instead of minting a duplicate) and deliberately
does **not**
re-stamp `issued_at`, so regenerating cannot be used to extend retention
indefinitely.

## The legacy `/verify` route

Echo issued certificates before the multi-org migration. Their QR codes
point to `/verify?<positional underscore-joined string>` and were already
physically printed onto PDFs that are in the wild. We cannot change those
QR codes — paper has been printed.

So the legacy route stays, untouched, **until approximately 2030** (when
echo decides no pre-migration certificate is still relevant). Do not
delete or refactor any of the files below before then.

Files that exist solely for legacy back-compat:

- `apps/web/src/app/verify/page.tsx` — legacy verify page (positional URL parser).
- `apps/web/src/app/api/certificates/verify/route.ts` — reads from the
  `legacy_certificates` table.
- `apps/web/src/app/login/adminpage/generateParams.ts` — old positional hash
  input builder. Not used at issuance anymore, kept as a record of the
  legacy URL contract.
- `apps/web/src/util/hashFunction.ts` — old SHA-512 over the positional string.
  Not used at issuance anymore.

The `legacy_certificates` table is a one-time snapshot taken during the
multi-org migration. **No new rows are ever inserted by the app.** Only
the historical echo certs live there.

### Do NOT "unify" the verify routes

Tempting refactor: "let's make `/verify` and `/org/<slug>/verify` share
code." Don't. The two routes have:

- Different URL formats (positional vs key=value).
- Different hash algorithms (over the positional string vs over the
  sorted key=value params).
- Different backing tables (`legacy_certificates` vs `certificates`).

Sharing code couples two contracts that need to evolve independently
(and the legacy one needs to *not* evolve at all).

## Per-template architecture

Templates are **immutable**. Editing a template creates a new row. The
cert URL embeds `t=<template_id>` so a verifier always knows exactly
which template was used to render the original PDF.

Consequence: editing a template (= inserting a new row) does NOT
invalidate any already-issued certificates, because the old template row
still exists and the old certs reference it by id.

`is_offered` marks a template as choosable on the org's public form. Any
number can be offered at once: with one the volunteer never sees a
chooser, with several they pick. Because saving a template inserts a new
row, the templates POST route retires superseded revisions by clearing
`is_offered` on older rows with the same `name`
(`apps/api/src/lib/templateOffering.ts`) — otherwise every past revision
would pile up in the chooser. The selection rule lives in
`packages/shared/src/offeredTemplates.ts` and is served publicly by
`/api/v1/org/[slug]/offered-templates`, which exposes id, name and
description only.

Verification never consults `is_offered`: `templates/[id]` fetches by id
without filtering, so un-offering a template cannot break certificates
already issued from it.

The cert hash deliberately **excludes** `t` (template id) from the hash
inputs — `canonicalHash` drops it before sorting. This means the hash
covers the verifiable data only, not the presentation choice. A
historical cert keeps verifying even if you delete the template row it
points to (which you shouldn't, but the hash would still match).

## Canonical hash format

Single source of truth: `packages/shared/src/canonicalHash.ts` + `packages/shared/src/certParams.ts`.

Algorithm:
1. Build a `URLSearchParams` from the cert fields (issuer side: see
   `buildCertParams`).
2. Drop `t` from the params.
3. Sort the remaining entries by key, ascending, with English collation
   (`localeCompare(b, "en")`). Not the runtime's locale: a Norwegian browser
   sorts "aa" after "z", and a genuine certificate would fail to verify.
4. Join as `key=value&key=value&...`.
5. SHA-512 hex over that UTF-8 byte sequence.

Issuer (`issueCertificate` in `apps/api/src/issuance/issue.ts`),
verifier (`OrgVerifyClient`), and seed scripts
all import from these utilities. Do NOT inline the algorithm anywhere
else — drift will silently invalidate certificates.

### Future idea: version-tag the hash

Today every cert is bound to v1 of the algorithm above — we cannot
change the param shape, the encoding, or the digest without invalidating
every cert in the wild. If a future change becomes necessary (add a
field that participates in the hash, change canonicalisation, swap
SHA-512 for something else), the escape hatch is to include a `v=2`
slot in the cert URL **and** in the hash inputs. The verifier reads
`v`, dispatches to the right algorithm. Old certs (no `v`) keep using
v1 forever; new certs get the new algorithm. Storing the `v` on the
certificates row (alongside the hash) lets the verifier route without
trusting the URL.

One known weakness to fix in v2: pairs are joined as `key=value&key=value`
without escaping. `name=Ola&role=Leder` in one field hashes the same as two
separate fields, so a link holder can move text between declared fields and
still see "verified". The moved text stays visible, and v1 is frozen, so it
is recorded here and not changed.

NOT implemented today and deliberately not added preemptively — the
dispatch costs nothing once we actually need v2, and adding it before
we need it is dead code. Captured here so the door stays visible.

## Org assets are the per-org content library

The `organizations` row carries identity only (id, slug, name). All
per-org content — signatures, logos, body-text blocks, lookup lists —
lives in `org_assets` keyed by `(organization_id, kind)`.

Kinds and their `content` jsonb shapes:

- `signature` — `{ photo, role, phone }` (the row's `name` column holds the
  person's name).
- `logo` — `{ image }` (row's `name` holds a human label).
- `body_text` — `{ text }` (row's `name` holds a block title).
- `lookup_list` — `{ items: [{ name, description, ... }] }` (row's `name`
  holds the list title).

`is_default` marks which assets are auto-picked when a template binding
asks for the "default" of a kind (e.g. "first default signature").
`sort_order` orders the defaults.

### Do NOT re-add per-org columns

The migration in `scripts/migrations/2026-05-org-assets.sql` deleted
the old columns `signatures`, `groups`, `generic_text` from
`organizations`. Adding a new echo-specific column is a regression —
put it in the asset library as a new kind, or extend an existing
kind's content jsonb.

## Templates' field_bindings drive PDF rendering

Every template carries a `field_bindings` jsonb column mapping pdfme
schema field names to a data source:

- `system` — qr_code, qr_info, qr_page, today
- `submission` — a key in the volunteer's submission data
- `composite` — a string template with `{key}` placeholders; `{key:date}`
  formats dates; optional `requireAll` blanks the field if any listed
  submission key is missing
- `asset` — a specific asset by id (+ optional `subField` to pick a
  jsonb path like `photo`, `text`, `image`)
- `asset_default` — the Nth default asset of a given kind (so an admin
  swap of "current Leder" propagates automatically)
- `lookup` — find an item in a lookup_list by matching its `name`
  against a submission key, return the named sub-field
- `choice` — `{ key, texts }`: the text written in the template for the
  option the volunteer chose in a dropdown. The editor's way to give each
  choice its own text; `lookup` does the same from Content and is kept only
  for templates that already use it

The resolver is `packages/shared/src/resolveBinding.ts`. The single PDF-input
builder is `buildPdfInput` in the same file.

### Implicit fallback

If a pdfme field has NO binding, the resolver looks for a submission key
of the same name. This is what lets simple templates ("PDF field name =
form field name") work without any binding configuration.

### Do NOT inline per-template rendering logic

The old `getPDFInput.tsx` had hardcoded echo-specific composite logic
(`student_role`, `verv_1`, `group_info`, …). All of that is gone. New
per-org PDF rules go into `field_bindings` (data in the DB), not code.

## Form fields

`FormFieldSchema` types: `text | date | dropdown | long_text | number`.
Dropdowns can specify static `options` or `optionsFromAsset` (a
`lookup_list` id). The public template API (`templates/[id]`) resolves
`optionsFromAsset` → `options` so the volunteer sees a static dropdown
without ever seeing the asset id.

`maxLength` on a text question is how much fits in the PDF box. The editor
works it out from the box size, the font size and any text around the answer
(`answerLimits` in `templateDraft.ts`) and writes it on save; the admin never
types it. The form stops at it and the submissions POST refuses anything
longer, so a long answer cannot spill over the rest of the certificate.

The template editor never shows a key or a binding. Each button
(`apps/web/src/util/templateDraft.ts`) writes the PDF field, its binding and,
for a question, its form entry together, with the key made from the label.
Removing a field removes all three. Fixed text is a `readOnly` field with no
binding: pdfme prints a field's own content only when it is `readOnly`. Text
with answers in it is shown as `[Question label]` and stored as a `composite`
binding with `{key}`; a question only used inside such a text stays in the
form and in the editor's list until it is removed there. The question dialog
takes the text before and after the answer, so admins never type brackets; an
optional answer with text around it gets `requireAll`, so the text disappears
with the answer. The Content page shows text blocks and lookup lists only to
organisations that already have some; new templates keep that content in the
template instead.

## Mandatory PDF elements

`validateTemplateForSave` (`packages/shared/src/validateTemplate.ts`) is run by the
designer before save and refuses templates without:

- A `qrcode` field (so certs are verifiable).
- A text field whose default `content` includes "attester.no" (the
  platform fingerprint, by user request).

Placement is the admin's choice. Removing this validation defeats the
constraint the user explicitly asked for.
