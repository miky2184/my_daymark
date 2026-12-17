# My Daymark

> Make every day count. — Habits · Progress · Consistency

Personal habit-tracking web app with a desktop dashboard and an installable mobile PWA, designed to run on a home Intel NUC.

- Architecture, data model and decisions: [ARCHITECTURE.md](ARCHITECTURE.md)
- Brand assets: [docs/brand](docs/brand)

## Status

**Phase 6 — ready to deploy.** Hardened (security headers, login and session limits) and packaged for the NUC: Docker image, Compose stack with a private PostgreSQL 18, nightly backups, optional Caddy TLS proxy, a read-only NUC inventory script and a post-deploy smoke test. See [deploy/DEPLOY.md](deploy/DEPLOY.md). Installation on the NUC is waiting for access and the database choice.

Features: Today and Dashboard, habit management with versioned history, installable offline PWA, My Library (Open Library search), achievements and Analytics. The interface is in English and Italian: the language is chosen in Settings (or on the sign-in page), saved on the account and applied on every device.

## Requirements

- Node.js 22+
- PostgreSQL 14+ (local development uses a private cluster, see below)

## Local setup

```bash
npm install
cp .env.example .env.local   # then set DATABASE_URL
```

Optional private PostgreSQL cluster for development, separate from any PostgreSQL already on the machine (port 54329, localhost only):

```bash
initdb -D .data/pg -U daymark --auth=trust
npm run db:local:start
createdb -h localhost -p 54329 -U daymark daymark
```

Then:

```bash
npm run db:migrate
npm run user:create -- --email you@example.com --name "Your name"
npm run dev
```

### Demo data

`npm run db:seed:demo` creates a separate demo account with 400 days of sample history, flagged `is_demo` and shown with a "Demo account" badge. Its credentials are written to `.data/demo-credentials.txt` (git-ignored). The seed refuses to touch any non-demo account.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Vitest: domain unit tests + service tests on in-memory PGlite |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run db:generate` | Generate a migration from `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations in `drizzle/` |
| `npm run db:local:start` / `db:local:stop` | Start/stop the private dev cluster |
| `npm run build:scripts` | Bundle the migration and user scripts for the Docker image |
| `npm run smoke -- <url>` | Read-only checks against a running instance |

To build while the dev server is running, use a separate output folder: `NEXT_DIST_DIR=.next-build npx next build`, then `NEXT_DIST_DIR=.next-build npx next start -p 3211`.

### Offline / PWA

The service worker is registered only in production builds (set `NEXT_PUBLIC_ENABLE_SW=1` to try it with `next dev`). Test offline behaviour with a production build: open Today once, then stop the server or switch the browser to offline. Installing requires HTTPS (or `localhost`).

## Configuration

All configuration comes from environment variables (see `.env.example`): `DATABASE_URL`, `APP_TIMEZONE` (default `Europe/Rome`), `SESSION_TTL_DAYS`, `COOKIE_SECURE`. No credentials live in the code.
