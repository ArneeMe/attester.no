# Development guide

Practical knowledge for working on this codebase — written for both humans
and AI assistants. Read [CLAUDE.md](../CLAUDE.md) (invariants) and
[ARCHITECTURE.md](ARCHITECTURE.md) (system map) before changing anything
touching verification, retention, or auth.

## Commands

```bash
npm install          # from the repo root; npm workspaces link apps/web, apps/api and packages/shared
npm run dev          # the web app (needs apps/web/.env.local, see .env.example)
npm run dev -w @attester/api   # the API on :8787; point API_URL at http://localhost:8787/v1
npm run typecheck    # tsc --noEmit
npm run lint         # eslint — 2 known warnings are acceptable, 0 errors
npm test             # vitest unit suite (src/**/*.test.ts only)
npm run test:e2e     # Playwright suite (apps/web/e2e/*.spec.ts), mocked APIs, no DB needed
npm run build        # next build — needs NEXT_PUBLIC_NHOST_* set (placeholders fine)
npm run stack:up     # the local test rig: real database, auth and API (needs Docker)
npm run stack:smoke  # one real pass through every flow, against the rig
```

Full verification before any commit:

```bash
rm -rf apps/web/.next && npm run typecheck && npm run lint && npm test \
  && NEXT_PUBLIC_NHOST_SUBDOMAIN=ci-placeholder NEXT_PUBLIC_NHOST_REGION=eu-central-1 npm run build \
  && npm run test:e2e
```

CI (`.github/workflows/ci.yml`) runs exactly this on every push/PR, and also
builds the API image (`api-image`) and runs the local test rig with its smoke
test (`stack`). A change to a database query or the schema is only really
tested by `stack`: the unit tests stub the database.

## The local test rig

Runs production's services on your own machine with invented data. Nothing
in it touches the real project. Needs Docker.

```bash
npm run stack:up      # start everything, set up the database, seed test data
npm run dev           # the web app, against the rig
npm run stack:smoke   # one real pass through every flow
npm run stack:logs    # what the services said
npm run stack:down    # stop it and delete its data
```

`stack:up` prints the addresses and the test logins. What runs
(`dev/docker-compose.yml`):

| Service | Where | What it is |
|---|---|---|
| Postgres, Hasura | `localhost:8080/console` | The real database layer, same Hasura version as Nhost |
| Nhost Auth | `localhost:4000` | The real auth service, with email verification off as in production. Reset mails go to the mail catcher |
| API | `localhost:8787` | Built from the same `Dockerfile` as production |
| Mailpit | `localhost:8025` | Catches every email. Nothing leaves the machine |
| Fake Digipost | `localhost:8090` | Checks each request's signature like Digipost does, and shows the letters it received |

- The seeded data: organisation `testorg` with Digipost on and one template,
  `annenorg` for testing that organisations cannot see each other, and three
  users. A fødselsnummer starting with `01` has a mailbox in the fake
  Digipost; use the synthetic `01818099912`.
- Keys are generated on first start into `.dev/` (gitignored). They are not
  secrets and exist only on your machine.
- `stack:up` writes `apps/web/.env.local` if you have none. If you have one,
  it prints the four lines the rig needs.
- The rig sets the schema up from `0000-baseline-schema.sql`, so that file
  is tested on every run. A column missing there fails the smoke test.
- CI runs the same rig and smoke test on every PR (job `stack`).
- **To test against the real Digipost test environment**, change
  `DIGIPOST_API_URL`, `DIGIPOST_BROKER_ID` and `DIGIPOST_PRIVATE_KEY` for the
  `api` service to your test sender's values. Keep them out of git.

What the rig does not cover: Cloudflare Workers, Proton's SMTP, and Nhost's hosted
configuration. There is no staging copy; the cut-over was tried on the
Worker's `workers.dev` address against production (ROADMAP "The cut-over, as
it went"), and the same works for a risky change.

## Conventions

### Strings & languages
- Every user-facing string lives in `apps/web/src/strings.ts`, in a `no` object and an
  `en` object. `Strings = typeof no` makes missing translations a **compile
  error** — never add a key to one language only.
- Public pages (landing, /om, form, auth) read the language from the URL:
  `?lang=en`, Norwegian default. Server components get it from `searchParams`,
  client components from `useSearchParams()`.
- **Exception — the verify page.** `/org/[slug]/verify` keeps its language in
  local React state and never writes `?lang=` into the URL. That URL is a
  frozen external contract (printed on paper, inside a QR code), and any extra
  param risks feeding the hash. Don't "make it consistent" with the others.
- Admin pages use `useAdminLang()` (`apps/web/src/util/useAdminLang.ts`,
  localStorage-persisted) and alias a subgroup:
  `const a = strings.admin.<page>;`.
- Interpolations are template functions in the dictionary:
  `title: (org: string) => \`...\``.
- Do NOT translate database-persisted values (asset names, template content,
  starter template data) — only UI chrome.

### API routes
- Routes live in `apps/api/src/routes/` and are registered in
  `apps/api/src/app.ts`. They take a web-standard `Request` and return a
  `Response` (`json()` from `../http`). No Next imports, no `runtime` export.
- The API is bundled with esbuild (`npm run build -w @attester/api`), so a
  dependency must be pure JavaScript. Native addons do not survive bundling.
- Org-scoped admin routes start with
  `const auth = await requireOrgMemberBySlug(req, slug); if (auth instanceof Response) return auth;`.
- Ids received from the client get an ownership check
  (`templateBelongsToOrg`, `submissionBelongsToOrg`) before use.
- Anonymous write endpoints get explicit size caps and strict shape
  validation and a ceiling on how much can pile up. There is no rate limiter.
- Hasura: only through `hasuraAdmin<T>(query, variables)`. Values go in
  variables, NEVER in the query string. Multiple root fields in one mutation
  run in a single transaction — use that for atomicity (see the /admin org
  creation for the client-generated-uuid trick).
- Deliberate failures: `json({ error: message }, { status })`
  with a message written for the reader.
- Never `console.*` in `apps/api`. `log(level, event, fields)` for an event,
  `reportError(e, "api" | "job", place)` for a failure outside a route's
  own catch. Pass free text through `scrub()` first.
- Unexpected failures: `return serverError(e, "api/route/path")`
  (`apps/api/src/lib/apiError.ts`). NEVER return the caught message — Hasura's
  text names tables and constraints, and one of these routes is the anonymous
  volunteer POST. It reports the error and returns `{ code: "server_error", requestId }`, leaving `error` unset
  so callers written as `json.error ?? "Kunne ikke laste maler"` keep their
  own wording.

### Database changes
- Migrations are hand-run SQL in `scripts/migrations/`, executed in the
  Hasura SQL console, then tables/columns must be (re-)tracked there.
- Every new table/column goes in TWO places: a dated migration file AND
  `0000-baseline-schema.sql` (which must stay a full, `IF NOT EXISTS`,
  fresh-install script).
- Think twice before any new table — the privacy model (CLAUDE.md) forbids
  anything that stores volunteer fields outside `submissions`.

### Tests
- Unit tests: pure `.ts` modules only (vitest has no JSX transform). Put
  logic in `apps/web/src/util/`, `packages/shared/src/` or `apps/api/src/` and test it there; keep React
  components thin.
- The rig's smoke test (`dev/smoke.ts`) is where a new flow gets one real
  pass through database, auth and API. Add a check there when you add a
  route or a table.
- E2E: `apps/web/e2e/*.spec.ts`, APIs mocked with `page.route()`. The verify tests
  compute the SHA-512 independently (`apps/web/e2e/helpers.ts`) — they are the guard
  on the hash contract, so a drift in either the page or the algorithm fails
  CI.
- E2E navigation timing: `next dev` compiles each route on first request,
  which under parallel workers regularly exceeds Playwright's 5s default. Give
  the **first** assertion after a navigation an explicit longer timeout (see
  `apps/web/e2e/landing.spec.ts`) rather than accepting a flaky spec.

## Gotchas (each of these has cost real time)

- **Stale `.next/types`** after switching branches breaks `tsc` with phantom
  module errors → `rm -rf .next` first.
- Scripts in `apps/web/scripts/` without imports need `export {}` or their top-level
  consts collide in tsc's global scope.
- In sandboxes with a pre-provisioned Chromium, run e2e with
  `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` instead of `playwright install`.
- `.claude/` is gitignored (AI worktrees live there) — keep it that way.
- `apps/web` runs as a plain Node server in production, but CI still builds
  the Cloudflare Worker (OpenNext) as a fallback. Until that build is
  removed, keep the code buildable for both: no `setInterval`/cron, no state
  in process memory, and no `export const runtime = 'edge'`. `apps/api` is
  plain Node and has none of these limits. Shared code in `packages/shared`
  must run in both, so it uses Web Crypto and no Node modules.
- `next-env.d.ts` is generated and lint-ignored; don't edit or lint it.

## Deploy checklist (per release)

1. Merge the PR to `main`. Both apps deploy themselves: when every CI job is
   green on `main`, `publish-api` and `publish-web` push
   `ghcr.io/arneeme/attester-api` and `attester-web` (`:latest` and
   `:<sha>`), and the server's timer pulls them within five minutes
   (`ops/api/update.sh`). Expect 15–20 minutes from merge to live. A
   migration therefore has to be in the database *before* the merge that
   needs it; new tables and columns are additive, so running it early is
   safe. The old Worker, kept as a fallback, is still built by Workers
   Builds from `main` with `npm run cf:build -w @attester/web` and
   `npm exec -w @attester/web -- wrangler deploy`, but no domain points at
   it.
2. Run any new `scripts/migrations/*.sql` in the Hasura console and (re-)track
   affected tables, before merging (see step 1). The first deploy of the rebuild needs four:
   `2026-11-notices.sql`, `2026-11-digipost.sql`,
   `2026-11-platform-errors.sql` and `2026-11-submission-status.sql`.
3. Env vars are split by who needs them.
   - **The web container:** `NEXT_PUBLIC_NHOST_*` are baked in at build time
     (`publish-web`); at run time it gets `API_URL` (`http://api:8787/v1`,
     inside the server) and `NHOST_ADMIN_SECRET`, which only the frozen
     legacy verify route uses (`ops/api/docker-compose.yml`).
   - **The API container:** required: `NHOST_SUBDOMAIN`, `NHOST_REGION`,
     `NHOST_ADMIN_SECRET` and `PUBLIC_APP_URL` (`https://attester.no`; every
     link in a QR code or an email is built from it). Optional:
     `PLATFORM_ADMIN_EMAILS` (unset ⇒ `/admin` disabled), `SMTP_HOST`,
     `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `NOTIFY_EMAIL_FROM` (unset
     host or sender ⇒ no email; the invite dialog shows the code to pass on).
     With Proton: `smtp.protonmail.ch`, `587`, the sending address as user,
     an SMTP token (Proton: Settings → IMAP/SMTP → SMTP tokens) as password,
     and the same address in `NOTIFY_EMAIL_FROM`, e.g.
     `attester.no <hei@attester.no>`. The address must exist in the Proton
     account. The addresses in `PLATFORM_ADMIN_EMAILS` get an email when an
     organisation asks to join, at most one an hour. `PORT` (default 8787), `SCHEDULER=off` to stop the built-in scheduler,
     `ERROR_STORE=off` to keep errors in the log only.
   - **Running the container.** `docker build -t attester-api .` from the
     repo root, then run it anywhere that runs a container and gives it a
     public HTTPS address: Fly.io, Cloud Run, Railway, Nhost Run. It listens
     on `PORT`, answers `/healthz`, runs as a non-root user and keeps no
     state on disk. Give it at least 512 MB; rendering a PDF needs memory.
   - **On UpCloud (chosen 2026-11).** `ops/api/` holds a compose file that
     runs the API and the web app behind Caddy, which fetches the HTTPS
     certificates itself. The web app answers on `WEB_DOMAIN`
     (`attester.no`) and gets only `NHOST_ADMIN_SECRET` from `.env`, for the legacy verify route.
     1. Create a Cloud Server: Ubuntu 24.04 LTS, 2 GB, in Stavanger or
        Helsinki, with your SSH key. Open ports 22, 80 and 443 in its
        firewall.
     2. Point A records for `api.attester.no`, `WEB_DOMAIN` and
        `WWW_DOMAIN` at the server's IP, as "DNS only" in Cloudflare. Caddy
        sends `WWW_DOMAIN` on to `WEB_DOMAIN` with a permanent redirect.
     3. On the server: `curl -fsSL https://get.docker.com | sh`, then
        `git clone https://github.com/ArneeMe/attester.no && cd attester.no/ops/api`,
        `cp .env.example .env` and fill it in.
     4. `docker compose up -d`. Check with
        `curl https://api.attester.no/healthz`.
     5. `sudo ./install-updater.sh` once. It installs a systemd timer that
        runs `update.sh` every five minutes as the checkout's owner, who
        must be able to run `docker`. The script pulls `main`, pulls the
        image and restarts only what changed. `journalctl -u attester-update`
        shows each run. Running `./update.sh` by hand does the same at once.
        Rolling back: put `API_TAG=<sha of a good commit>` in `.env` and run
        `docker compose up -d`; remove it again to follow `main`.
        `docker compose up -d --build` still builds on the server if GHCR
        is down.
     6. Harden the host (done on the production server 2026-11-29):
        `ufw` allowing only 22, 80 and 443; SSH by key only
        (`PasswordAuthentication no`, and `PermitRootLogin prohibit-password`
        in `/etc/ssh/sshd_config.d/10-herding.conf`); `apt-get install
        fail2ban` (its SSH jail is on by default); unattended upgrades with
        `Unattended-Upgrade::Automatic-Reboot "true"` and a reboot time of
        04:30 in `/etc/apt/apt.conf.d/52-omstart`. Port 22 stays open to all,
        since the owner has no fixed IP. Docker publishes only 80 and 443.
     Both containers run locked down: no Linux capabilities (Caddy keeps
     only the right to listen on 80 and 443), no way to gain privileges, a
     memory and process limit, and the API's file system is read-only
     except `/tmp`. CI and the test rig run the API the same way, so a
     change that needs to write to disk fails there first.
     Caddy writes no access log, so no IP address is kept. The API's own log
     goes to Docker, capped at five files of 10 MB. Nothing here is
     UpCloud-specific: the same steps work on any Linux machine.
4. Digipost (optional; without it the feature is hidden everywhere). Set
   these as secrets on the API container:
   - `DELIVERY_KEY`: `openssl rand -base64 32`. Seals fødselsnummer and
     queued PDFs. Losing it makes queued letters unreadable, nothing else.
   - `DIGIPOST_BROKER_ID`: the sender id from Digipost. Requests are signed as
     this sender. `DIGIPOST_SENDER_ID` is only for sending on behalf of
     another sender; leave it unset otherwise.
   - `DIGIPOST_PRIVATE_KEY`: the private key as PEM. From the `.p12`:
     `openssl pkcs12 -in cert.p12 -nocerts -nodes | openssl pkey`. If the
     secret store dislikes newlines, base64 the PEM; both forms are read.
   - `DIGIPOST_API_URL`: defaults to the test environment,
     `https://api.test.digipost.no`. Production must be set by name:
     `https://api.digipost.no`.

   Then turn Digipost on for one organisation at `/admin` and issue one
   certificate to a test person. Never paste the key or a real fødselsnummer
   into a chat, an issue or a commit.
5. One-time Nhost setup (Settings → Auth):
   - **Allowed Redirect URLs** must contain every origin you use, with the
     `/login/reset` path — production, `http://localhost:3000`, and a
     wildcard for Worker previews (`https://*-attester-no.<account>.workers.dev/...`).
     A missing entry fails password reset with `The value of
     "options.redirectTo" is not allowed` — it's an allowlist, not a bug.
   - **Client URL** should be the production origin, not localhost.
   - **Email verification stays off.** Only platform admins need a verified
     address, set once in the SQL editor:
     `update auth.users set email_verified = true where email = '<admin>';`
   - Email verification and the minimum password length are project settings,
     not code. `PASSWORD_MIN_LENGTH` in `apps/web/src/util/auth.ts` only mirrors the
     latter for a friendly client-side message — keep the two in sync.
6. The uptime check (`ops/uptime/`), on any machine that is not the API's
   host: `WEB_URL`, `API_ORIGIN` (the API's address without `/v1`) and
   `SMTP_USER`, `SMTP_PASSWORD` (a Proton SMTP token of its own) and
   `ALERT_EMAIL` in the environment, then `docker compose up -d` in that
   folder. Gatus checks the front page, the API's `/healthz` and that the web
   app reaches the API, every five minutes. Three failures in a row send an
   email, and recovery sends another. The alert names the check, never
   a user. The status page is on port 8080, bound to localhost only.

## Working style that has worked here

- Small, independently shippable slices; stacked PRs when they depend on each
  other (base each PR on its parent branch, retarget as parents merge).
- **`main` auto-deploys to production** through GHCR and the server's
  timer, so anything merged is live within about 20 minutes. Work goes straight to `main` in small PRs;
  `develop` was the integration branch for the rebuild and is retired.
- Stack only genuinely dependent work; unrelated branches go off `main` in
  parallel. A stacked child does NOT auto-retarget unless the merged branch is
  deleted, and a child that quietly merges into a dead branch loses its work.
  This has happened once already.
- Hygiene-only PRs get closed unreviewed. Fold small fixes into whatever
  larger change already touches those files.
- Group changes by review difficulty: language/tests/UI polish are quick
  approvals; anything touching issuance, retention, auth, or tenancy gets its
  own clearly-labelled PR for deep review.
- Update CLAUDE.md in the same commit as any change to an invariant it
  documents. Stale invariant docs are worse than none.
