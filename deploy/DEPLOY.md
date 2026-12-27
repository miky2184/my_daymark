# Deploying My Daymark on the NUC

Everything runs with Docker Compose on one host: no Kubernetes, no external services.
PostgreSQL is never published on a host port, and the app listens on `127.0.0.1` by default,
behind a TLS reverse proxy.

> Nothing in this guide changes an existing PostgreSQL, proxy or firewall unless a step says so
> explicitly. Those steps are marked **needs your OK**.

## 0. Inventory (read-only)

Copy `deploy/nuc-check.sh` to the NUC and run it. It only reads: OS, Docker, listening ports,
existing PostgreSQL clusters and containers, reverse proxies, firewall, timezone.

```bash
bash nuc-check.sh > nuc-report.txt
```

Two decisions come out of the report:

| Decision | Option A (recommended) | Option B |
|---|---|---|
| Database | **Dedicated container** `postgres:18-alpine` (profile `db`), its own volume, no published port. Leaves any existing PostgreSQL untouched. | A new role and database on the **existing PostgreSQL**. Smaller footprint, but needs changes to that install (**needs your OK**). |
| HTTPS (required to install the PWA on a phone) | **Existing reverse proxy** on the NUC → `127.0.0.1:3100`. | **Bundled Caddy** (profile `proxy`) with `tls internal`, or a public domain with Let's Encrypt. Needs ports 80/443 free. |

Tailscale (`tailscale serve`) is another simple way to get HTTPS on a home server without
opening ports to the internet.

## 1. Prerequisites

- Docker Engine 24+ with the Compose plugin (v2.20+, for `depends_on.required`).
- About 1 GB of disk for images, plus the database and backups (small: a few MB per year).

## 2. Configure

```bash
git clone <your repository> daymark && cd daymark      # or copy the project folder
cp .env.example .env && chmod 600 .env
openssl rand -base64 32                                 # use as POSTGRES_PASSWORD
```

Edit `.env`:

- **Option A**: keep `COMPOSE_PROFILES=db`; put the same password in `POSTGRES_PASSWORD` and in `DATABASE_URL`
  (`postgres://daymark:<password>@db:5432/daymark`). URL-encode the password if it contains `/`, `+` or `=`,
  or generate one with `openssl rand -hex 24`.
- **Option B**: remove `db` from `COMPOSE_PROFILES`, set
  `DATABASE_URL=postgres://daymark:<password>@host.docker.internal:5432/daymark`, then see §6.
- `APP_PORT`: pick a port that the report shows as free (default 3100).
- Behind HTTPS keep `COOKIE_SECURE=true`. Plain `http://` on the LAN only for a first test: `COOKIE_SECURE=false` and `APP_BIND=0.0.0.0`.

## 3. Start

```bash
docker compose build
docker compose up -d
docker compose ps            # db healthy, migrate exited 0, app healthy, backup running
```

The `migrate` service applies the SQL migrations in `drizzle/` before `app` starts, on every `up`.

Create your account (the password is asked for without echo):

```bash
docker compose run --rm -it app node scripts/create-user.mjs --email you@example.com --name "Your name" --locale it   # or en
```

Check the deployment (read-only HTTP checks, from a machine with the repository and Node):

```bash
npm run smoke -- http://127.0.0.1:3100
```

## 4. HTTPS

**Existing proxy** (example for nginx; adapt to what the NUC runs, **needs your OK** before editing it):

```nginx
location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_set_header Host $http_host;              # keeps a non-standard port such as :4443
    proxy_set_header X-Forwarded-Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

The proxy must pass the browser's host **including the port** (`$http_host`, not `$host`): the sync API and Server Actions compare it with the browser's `Origin`, and a mismatch makes every save fail with 403.

**Bundled Caddy**: set `COMPOSE_PROFILES=db,proxy` and `DAYMARK_DOMAIN` (for example `daymark.home.arpa`, resolvable
on your LAN), then `docker compose up -d`. With `tls internal`, export Caddy's root certificate and install it on your
phone once:

```bash
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./daymark-root.crt
```

## 5. Backups and restore

`backup` runs `pg_dump` every night at `BACKUP_HOUR` and keeps `BACKUP_KEEP_DAYS` days in `BACKUP_DIR` (`./backups`).

```bash
docker compose run --rm backup now          # backup on demand
ls -lh backups/
```

Copy `backups/` to another disk or machine regularly: a backup on the same disk doesn't survive a disk failure.

Restore (overwrites the current data):

```bash
docker compose stop app
docker compose run --rm -v "$PWD/backups:/restore:ro" --entrypoint sh backup -c \
  'pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" /restore/daymark-YYYYMMDD-HHMMSS.dump'
docker compose start app
```

## 6. Option B: existing PostgreSQL (needs your OK)

Run as the PostgreSQL superuser, after confirming the version from the report (PostgreSQL 14+):

```sql
CREATE ROLE daymark LOGIN PASSWORD '<password>';
CREATE DATABASE daymark OWNER daymark;
```

The containers reach the host through `host.docker.internal` (the `docker0` address, usually `172.17.0.1`), connecting
from the fixed subnet `DAYMARK_SUBNET` (default `172.29.84.0/24`). PostgreSQL must listen on the `docker0` address
(`listen_addresses`), and `pg_hba.conf` needs one line, before any broader `host` rule:

```
host  daymark  daymark  172.29.84.0/24  scram-sha-256
```

then `sudo systemctl reload postgresql`. Use the cluster's real port in `DATABASE_URL` (`pg_lsclusters` shows it).
Never expose the PostgreSQL port to the internet.

## 7. Updates

```bash
git pull
docker compose build
docker compose up -d        # migrate runs first, then the new app replaces the old one
```

Open pages pick up the new version through the "A new version is ready · Reload" notice.

## 7a. Reminders (Web Push, optional)

Per-habit reminders, the evening nudge and the "summary is ready" notice are sent by the app
itself (a timer in the server process, once a minute) through the browsers' push services
(Google FCM for Chrome/Android, Apple for Safari/iOS, Mozilla for Firefox). The payload is
encrypted end to end; nothing else leaves the NUC.

1. Generate the keys once: `docker run --rm node:22-alpine npx -y web-push generate-vapid-keys`.
2. In `.env`: `VAPID_PUBLIC_KEY=…`, `VAPID_PRIVATE_KEY=…`, `VAPID_SUBJECT=https://<your domain>`.
3. `docker compose up -d app`, then on each phone: Settings → Reminders → Turn on.
   iPhone: add the app to the Home Screen first (iOS 16.4+).

The app log shows `[reminders] push reminders on` when the keys are loaded.

A habit's reminders are set in the habit: fixed times (each tied to its slot when the counts
match, e.g. teeth at 07:30 / 15:00 / 21:00) or every N hours in a window. They are skipped
while you are on pace and stop once the habit is done.

### iOS Shortcuts (POST /api/log)

Settings → Shortcuts creates personal tokens (only their sha-256 is stored; they can only log
progress). A shortcut calls `POST https://<your domain>/api/log` with
`Authorization: Bearer <token>` and a JSON body such as `{"habit": "<id or name>", "amount": 250}`,
and gets a plain-text answer to show as a notification. Nothing to configure on the server;
requests are rate-limited per address. Revoke a token from the same page.

## 7b. Garmin Connect sync (optional)

The "Sync" button on Today pulls steps and sleep for today and the two days before
into the habits that use the **steps ring** and **night sky** visuals. It goes through the
`garmin` service (profile `garmin`, folder `garmin/`), built on the unofficial
`python-garminconnect` library: it logs in with your Garmin account, is not endorsed by
Garmin and may stop working when Garmin changes its login.

1. In `.env` (keep it `chmod 600`):

   ```bash
   COMPOSE_PROFILES=garmin          # add to what is there, comma-separated
   GARMIN_EMAIL=you@example.com
   GARMIN_PASSWORD=...
   GARMIN_SYNC_TOKEN=...            # openssl rand -hex 32
   GARMIN_DAYMARK_EMAIL=...         # the Daymark login that gets the button
   ```

2. Build and start: `docker compose build && docker compose up -d`.
3. Account with two-step verification (MFA): log in once interactively, then restart it:
   `docker compose run --rm garmin python app.py login && docker compose restart garmin`.
   The session tokens stay in the `garmin-tokens` volume; the service logs in again with the
   password only when Garmin rejects them.
4. Check: `docker compose logs --tail 20 garmin`. A "login failed" line means wrong
   credentials, MFA needed (step 3) or Garmin blocking logins for a while.

The app also syncs on its own: every `WEARABLE_SYNC_MINUTES` (default 30, minimum 15;
`0` leaves only the button), skipping 01:00–06:00 local time, and right before a steps or
sleep reminder, so the reminder sees fresh data. Failures back off (up to 2 hours; a login or
rate-limit error waits at least an hour), and `docker compose logs app | grep wearables` shows
each automatic sync that changed something. An open app reloads its data when it comes back
to the foreground after 5 minutes. The data is still only as fresh as the watch's last
upload to Garmin Connect.

Two more things come from Garmin only, through the same service and sync:

- **Activities.** A yes/no or times-a-week habit can be tied to a Garmin activity in its
  form ("Ticked by a Garmin activity": swimming, running, cycling, walking, hiking,
  strength). A recorded activity of that kind ticks the habit on its day; ticks are never
  removed by the sync. Activities come from `GET /activities?from&to`.
- **Weigh-ins.** A goal of the "reach a value" kind with readings from the **Garmin
  scale** gets the day's latest weigh-in (last 7 days at each sync) from
  `GET /weight?from&to`. Typed readings stay next to them.

The service publishes no port; only the app calls it, with `GARMIN_SYNC_TOKEN`.
Turn it off by removing `garmin` from `COMPOSE_PROFILES` and running
`docker compose up -d --remove-orphans`.

## 7c. Google Health sync (Fitbit, Pixel Watch; optional)

The same "Sync" button (and the background sync of 7b) also reads steps and sleep from the
official Google Health API, read-only. With Garmin on the same account, **the higher value of
the day wins** (you may wear either device; adding them would count steps twice); while one
source is down, values only go up. Sleep is the main sleep that ends on that morning.

1. Google Cloud Console, in an existing project or a new one:
   - *APIs & Services → Library*: enable **Google Health API**.
   - *Google Auth Platform → Data access*: add the scopes
     `.../auth/googlehealth.activity_and_fitness.readonly`, `.../auth/googlehealth.sleep.readonly`
     and (optional, for "last upload at") `.../auth/googlehealth.settings.readonly`.
   - *Audience*: **In production** (in "Testing" Google expires the token after 7 days).
     Unverified is fine for personal use: the consent page shows a warning you accept.
   - *Clients → Create client → Desktop app* (e.g. "Daymark"); keep its ID and secret.
2. The Google account needs a Google Health profile (set up in the Google Health app).
3. On a machine with a browser (your Mac), in the repo:

   ```bash
   GOOGLE_HEALTH_CLIENT_ID=... npm run google-health:auth   # the secret is asked hidden
   ```

   Sign in, accept, and copy the printed `GOOGLE_HEALTH_REFRESH_TOKEN=...` line.
4. In the NUC's `.env` (`chmod 600`):

   ```bash
   GOOGLE_HEALTH_CLIENT_ID=...
   GOOGLE_HEALTH_CLIENT_SECRET=...
   GOOGLE_HEALTH_REFRESH_TOKEN=...
   GOOGLE_HEALTH_DAYMARK_EMAIL=...   # the Daymark login the data belongs to
   ```

   then `docker compose up -d`. No extra container: the app calls Google directly.
5. Check: tap Sync on Today; `docker compose logs app | grep wearables` shows failures.
   "Fitbit: sign-in failed" means the token was revoked or expired: run step 3 again.

Revoke access any time at https://myaccount.google.com/permissions.

## 8. Security checklist

- [ ] No `ports:` on `db`; `docker compose ps` shows no `5432` mapping.
- [ ] `APP_BIND=127.0.0.1` unless the NUC firewall restricts access to the LAN.
- [ ] `.env` is `chmod 600` and not in git.
- [ ] HTTPS in front of the app; `COOKIE_SECURE=true`.
- [ ] Backups copied off the NUC.
- [ ] `npm run smoke` passes after each update.

## 9. Troubleshooting

- `migrate` exits 1 → `docker compose logs migrate` (usually a wrong `DATABASE_URL` or password).
- `app` unhealthy → `docker compose logs app`; `/api/health` returns 503 when the database is unreachable.
- Signed out right after signing in → you're on plain `http://` with `COOKIE_SECURE=true`.
- Login says "Too many attempts" → wait 15 minutes (per-account and per-IP limits).
