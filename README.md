# Activity Tracker

See the status of work for every **project**, **team** and **person**, without chasing updates.
Built for about 40–50 people, signing in with Google, on Windows and Android (an installable web app, PWA).

- **Web:** Next.js 16 (App Router), React 19, Tailwind CSS 4, TanStack Query
- **API:** NestJS 12 (ESM), Zod validation shared with the web app
- **Data:** PostgreSQL 17, Prisma 7 (driver adapter `@prisma/adapter-pg`)
- **Jobs:** pg-boss (the queue lives in PostgreSQL, no Redis)
- **Deploy:** Docker Compose behind Caddy (automatic HTTPS), one small server

The design document is in [`docs/Activity_Tracker_Solution_Design.docx`](docs/Activity_Tracker_Solution_Design.docx).

---

## Quick start (development)

Prerequisites: **Git**, **Node.js 22.12+** (24 LTS recommended), **pnpm 10 or newer** (tested with 12.26), **Docker Desktop**.
On Windows you can check and install them with `scripts\verify-env.ps1` (`-Install` installs what is missing).

```bash
# 1. Configure the API first (the Prisma tools read DATABASE_URL from this file)
cp apps/api/.env.example apps/api/.env        # Windows: copy apps\api\.env.example apps\api\.env
#    then edit apps/api/.env:
#      SESSION_SECRET  -> a long random string (see the comment in the file)
#      ADMIN_EMAILS    -> keep boss@example.com for development; add your real Google email too (comma separated)
#      AUTH_DEV_LOGIN=true is already set, so you can sign in without Google while developing

# 2. Install dependencies, build the shared package and generate the Prisma client
pnpm install
pnpm bootstrap

# 3. Start PostgreSQL and create the tables
pnpm db:up
pnpm db:migrate       # first run: asks for a name, type "init". Creates apps/api/prisma/migrations
pnpm db:seed          # admin user + a sample team, project and activities

# 4. Run everything
pnpm dev              # web on http://localhost:3000, API on http://localhost:3001
```

Open <http://localhost:3000>. With dev sign-in enabled the login page shows quick buttons for the
sample users (`boss` = admin, as long as `boss@example.com` is in `ADMIN_EMAILS`; `asha` = manager; `ravi` and `meera` = members).

> **Commit the generated `apps/api/prisma/migrations` folder.** Production deploys run `prisma migrate deploy`,
> which applies exactly those files.

### Start script (Windows)

After the first setup, one command starts everything (Docker, database, migrations, API and web app) and opens the browser:

```
start.cmd                  development mode (auto-reload)
start.cmd -Production      builds, then runs the built servers (needed to test installing it as an app)
start.cmd -NoBrowser       do not open the browser
start.cmd -Stop            stop the servers and the database container (your data is kept)
```

`start.cmd` simply runs `start.ps1` with the execution policy relaxed for that one run; you can also run `.\start.ps1` from PowerShell.
It is safe to run repeatedly: it creates `apps\api\.env` with a fresh `SESSION_SECRET` if the file is missing, starts Docker Desktop if it is not
running, waits for PostgreSQL to be healthy, installs packages and applies migrations only when needed, and refuses to start if ports 3000 or 3001 are taken.
On a brand-new database it also creates the first migration and the sample data. Press Ctrl+C to stop the servers.

### Looking at the database

```
pnpm db:studio                                   a browser view of every table (opens http://localhost:5555)
docker exec -it activity-tracker-db psql -U tracker -d activity_tracker     command-line access
```

Or connect any PostgreSQL tool (DBeaver, pgAdmin, TablePlus) to `localhost`, port `5432`, database `activity_tracker`,
user `tracker`, password `tracker_dev_password`. Table names have capital letters, so quote them in SQL: `SELECT * FROM "AuditLog"`.
Use these to look. Make changes through the app, which keeps status history, health and the activity log correct.

### After you change `schema.prisma`

Create and apply a migration, then commit the new folder under `apps/api/prisma/migrations`:

```
pnpm db:migrate        # name it after the change, e.g. activity_log
pnpm db:generate       # refresh the Prisma client
```

`start.cmd` only applies migrations that already exist; it does not create new ones.

### Check that it all works

With the API running and the database seeded:

```bash
pnpm smoke            # 47 end-to-end checks against the running API
pnpm test             # unit tests (state machine, health rules, CSV)
pnpm typecheck
pnpm build
```

`pnpm smoke` exercises sign-in, CSRF protection, role permissions, the status state machine, optimistic
locking, notifications, reports, CSV export and the activity log (47 checks). It needs the sample data from `pnpm db:seed`. It changes that data as it runs, so to repeat it use a clean database: `pnpm db:reset` then `pnpm db:seed`.

---

## What you get

| Area | Included |
|---|---|
| **Sign-in** | Google OIDC (state + PKCE), session cookie, domain restriction or admin invite-only, dev login for local work |
| **Roles** | Admin, Manager, Member, Viewer. Everyone can read everything; writes depend on role |
| **My Work** | Your open activities grouped by status, overdue / blocked / stale counters, quick-update sheet |
| **Quick update** | Change a status in about three taps. Only valid transitions are offered; blocking needs a reason |
| **Projects** | CRUD, milestones, board by status, progress and health calculated from the activities |
| **Teams / People** | Team workload, blockers, member management, per-person progress with weekly completions |
| **Dashboard** | All active projects by health (worst first) and the work that needs attention |
| **Reports** | Project health table, CSV export (spreadsheet-safe) |
| **Notifications** | In-app inbox, optional Web Push, daily digest, due-soon / overdue / stale reminders (deduplicated) |
| **PWA** | Installable on Windows (Edge/Chrome) and Android, offline read-only fallback, push handler |
| **Admin** | Add users by email before their first sign-in, change roles, deactivate |
| **Activity log** | Admin → Activity log: every sign-in, create, edit, status change, comment and export, with who, when, from which IP address, filters, text search and CSV export (stored in the `AuditLog` table) |
| **Safety** | Audit log, append-only status history, optimistic locking on edits, rate limiting, CSRF header, helmet |

### How health is calculated

Defined in `apps/api/src/health/health.rules.ts` (pure functions with tests); thresholds live in
`packages/shared/src/constants.ts`.

| Measure | Rule |
|---|---|
| Progress | Estimated hours of DONE work ÷ estimated hours of all non-cancelled work (counts when nothing is estimated) |
| Stale | An in-progress or blocked activity with no update for 3 working days |
| RED | A blocker older than 3 days, or the target date has passed while under 100% |
| AMBER | Any overdue or stale activity |
| GREEN | Everything else (GREY when there is no data, or the project is on hold or cancelled) |

Health is recalculated after every change and nightly, and stored on the project so dashboards stay fast.

---

## Folder structure

```
activity-tracker/
├─ apps/
│  ├─ api/                         NestJS API
│  │  ├─ prisma/                   schema.prisma, seed.ts (migrations/ appears after `pnpm db:migrate`)
│  │  ├─ prisma.config.ts          database URL + seed command (Prisma 7)
│  │  └─ src/
│  │     ├─ main.ts, app.module.ts
│  │     ├─ config/                environment validation (Zod)
│  │     ├─ prisma/                PrismaService (driver adapter)
│  │     ├─ common/                decorators, Zod pipe, exception filter, audit, mappers, CSV
│  │     ├─ auth/                  Google OIDC, sessions, guards (session + CSRF, roles)
│  │     ├─ users/ teams/ projects/ milestones/
│  │     ├─ activities/            status state machine, history, comments, optimistic lock
│  │     ├─ health/                health rules (pure) + service
│  │     ├─ reports/               dashboard, person/team/project reports, CSV export
│  │     ├─ audit/                 activity log queries and export (admin only)
│  │     ├─ notifications/         inbox + Web Push
│  │     └─ jobs/                  pg-boss schedules (nightly health, stale, due, digest)
│  └─ web/                         Next.js PWA
│     ├─ public/                   sw.js (service worker), offline.html, icons/
│     └─ src/
│        ├─ app/                   login, (app)/{my-work,dashboard,projects,teams,people,reports,admin}
│        ├─ features/              activities, projects, notifications
│        ├─ components/            ui.tsx, offline-banner
│        └─ lib/                   api client, query hooks, formatting, push
├─ packages/shared/                Zod schemas, enums, state machine, types (used by web and api)
├─ docker/                         Dockerfile (api + web targets), Caddyfile
├─ start.cmd, start.ps1            one-command start/stop for Windows
├─ scripts/                        smoke-test.mjs, verify-env.ps1
├─ docs/                           design document (Word)
├─ docker-compose.yml              development database
├─ docker-compose.prod.yml         production stack
└─ .github/workflows/ci.yml        install, typecheck, test, build
```

---

## Google sign-in

1. In Google Cloud Console create a project, then **APIs & Services → OAuth consent screen**
   (Internal if you use Google Workspace, otherwise External).
2. **Credentials → Create credentials → OAuth client ID → Web application.**
3. Add the authorised redirect URI
   - development: `http://localhost:3001/api/v1/auth/google/callback`
   - production: `https://YOUR-DOMAIN/api/v1/auth/google/callback`
4. Put the client ID and secret in `apps/api/.env` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
5. Decide who may sign in:
   - **Company Workspace:** set `ALLOWED_DOMAIN=yourcompany.com`. Anyone with a verified account on that domain is added as a Member.
   - **Personal Gmail or mixed accounts:** leave `ALLOWED_DOMAIN` empty and add people under **Admin → Users** before they sign in.
   - Emails listed in `ADMIN_EMAILS` can always sign in and become Admin.

`AUTH_DEV_LOGIN` is ignored (forced off) when `NODE_ENV=production`.

---

## Deploying

One VM with Docker (2 vCPU / 4 GB is plenty), a domain name pointing at it, ports 80 and 443 open.

```bash
cp .env.production.example .env     # fill in DOMAIN, POSTGRES_PASSWORD, SESSION_SECRET, Google settings
docker compose -f docker-compose.prod.yml up -d --build
```

This starts PostgreSQL, applies migrations (`migrate`), the API, the web app, Caddy (automatic HTTPS) and a nightly
`pg_dump` backup into `./backups` (14 days kept; copy them off the server as well). Update with `git pull` and the same command.

> The Docker files were written carefully but have not been run in the environment where this project was prepared.
> Do a trial deploy on a spare machine before relying on them.

---

## Not built yet

These are in the design but deliberately left for later phases:

- Drag-and-drop on the board (status changes use the quick-update sheet, which also records history)
- Excel import of existing activities (CSV export exists)
- Email notifications and the SMTP settings (in-app and Web Push exist)
- Per-user timezone for digests (one `APP_TIMEZONE` for all)
- Project health history / trend charts (`ProjectSnapshot`), dependencies, risks, timeline view
- OpenAPI docs, Playwright end-to-end tests
- Editing an activity's fields from the UI (the API supports it, including optimistic locking)

## Troubleshooting

- **`prisma migrate` / `generate` fails downloading binaries:** a proxy or firewall is blocking `binaries.prisma.sh`. Allow it, or set `HTTPS_PROXY`.
- **`Invalid environment configuration` on API start:** the message lists exactly which variables in `apps/api/.env` are missing or too short.
- **`PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`:** create `apps/api/.env` (step 1 above). In CI or Docker builds a dummy value is enough for `prisma generate`.
- **Port already in use (3000, 3001, 5432):** stop the other program, or change the port; `scripts\verify-env.ps1` lists what is using them.
- **`ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` during `pnpm install`:** pnpm 11+ refuses packages published in the last day. The committed `pnpm-lock.yaml` only contains older releases, so a plain `pnpm install` passes. If you add or upgrade a package and hit this, wait a day or pick the previous version; avoid adding `minimumReleaseAgeExclude` entries just to get past it.
- **pnpm says build scripts were ignored (`ERR_PNPM_IGNORED_BUILDS`):** the packages allowed to run install scripts are listed under `allowBuilds` in `pnpm-workspace.yaml` (pnpm 12 no longer reads this from `package.json`).
- **Install `prisma@7` explicitly.** The plain `prisma` package's `latest` tag may point to a pre-release of a newer major version.
- **Push notifications:** need `VAPID_*` keys and HTTPS (or `localhost`). On an Android phone use Chrome's USB port forwarding or a tunnel while developing.
