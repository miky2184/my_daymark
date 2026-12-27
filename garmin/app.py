"""
My Daymark: Garmin Connect bridge.

A tiny HTTP service that only the Daymark app can reach (private Docker network, no
published port). It reads daily steps and sleep from Garmin Connect through the
unofficial `garminconnect` library and returns them as JSON; it stores nothing but the
Garmin session tokens (in GARMINTOKENS, a private volume).

  GET /health              -> {"ok": true, "loggedIn": bool}
  GET /daily?date=YYYY-MM-DD  (Authorization: Bearer $GARMIN_SYNC_TOKEN, as below)
                           -> {"date", "steps": int|null, "sleepSeconds": int|null,
                               "lastSync": ISO UTC of the watch's last upload | null}
  GET /weight?from=YYYY-MM-DD&to=YYYY-MM-DD
                           -> {"weights": [{"date", "kg"}]}  (the day's last weigh-in, e.g. Index scale)
  GET /activities?from=YYYY-MM-DD&to=YYYY-MM-DD
                           -> {"activities": [{"date", "type", "group", "durationSeconds"}]}
                              group: swimming | running | cycling | walking | hiking | strength | other

One-off interactive login (asks for the MFA code, if the account has one):
  docker compose run --rm garmin python app.py login
"""

import hmac
import json
import logging
import os
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s garmin %(levelname)s %(message)s")
log = logging.getLogger("garmin")

EMAIL = os.environ.get("GARMIN_EMAIL", "")
PASSWORD = os.environ.get("GARMIN_PASSWORD", "")
SYNC_TOKEN = os.environ.get("GARMIN_SYNC_TOKEN", "")
TOKENS = os.environ.get("GARMINTOKENS", "/data")
PORT = int(os.environ.get("PORT", "8000"))
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Past days are cached briefly (several syncs in a row ask for them again); today never is:
# the watch may upload a second after a sync, and the next tap must see it.
PAST_CACHE_SECONDS = 600
# Weigh-ins and activities over a range: a short cache, so a new upload shows up soon.
RANGE_CACHE_SECONDS = 120

_lock = threading.Lock()
_client: Garmin | None = None
_cache: dict[str, tuple[float, dict]] = {}


def _login(interactive: bool = False) -> Garmin:
    client = Garmin(
        EMAIL or None,
        PASSWORD or None,
        prompt_mfa=(lambda: input("Codice MFA Garmin: ").strip()) if interactive else None,
    )
    # Saved tokens first; email/password only when they are missing or rejected.
    client.login(TOKENS)
    return client


def _get_client() -> Garmin:
    global _client
    if _client is None:
        _client = _login()
    return _client


def _daily(date: str) -> dict:
    hit = _cache.get(date)
    is_today = date >= time.strftime("%Y-%m-%d")
    if hit and not is_today and time.monotonic() - hit[0] < PAST_CACHE_SECONDS:
        return hit[1]
    global _client
    for attempt in (1, 2):
        client = _get_client()
        try:
            summary = client.get_user_summary(date) or {}
            sleep = client.get_sleep_data(date) or {}
            break
        except GarminConnectAuthenticationError:
            # Expired session: log in again once with the stored credentials.
            _client = None
            if attempt == 2:
                raise
    steps = summary.get("totalSteps")
    sleep_seconds = (sleep.get("dailySleepDTO") or {}).get("sleepTimeSeconds")
    last_sync = summary.get("lastSyncTimestampGMT")
    data = {
        "date": date,
        "steps": int(steps) if isinstance(steps, (int, float)) else None,
        "sleepSeconds": int(sleep_seconds) if isinstance(sleep_seconds, (int, float)) and sleep_seconds > 0 else None,
        "lastSync": f"{last_sync[:19]}Z" if isinstance(last_sync, str) and len(last_sync) >= 19 else None,
    }
    _cache[date] = (time.monotonic(), data)
    return data


def _with_client(fetch):
    """Run a Garmin call, logging in again once if the session expired."""
    global _client
    for attempt in (1, 2):
        client = _get_client()
        try:
            return fetch(client)
        except GarminConnectAuthenticationError:
            _client = None
            if attempt == 2:
                raise


def _weights(start: str, end: str) -> dict:
    key = f"weight:{start}:{end}"
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < RANGE_CACHE_SECONDS:
        return hit[1]
    raw = _with_client(lambda c: c.get_weigh_ins(start, end)) or {}
    out = []
    for day in raw.get("dailyWeightSummaries") or []:
        latest = day.get("latestWeight") or {}
        grams = latest.get("weight")
        date = latest.get("calendarDate") or day.get("summaryDate")
        if isinstance(grams, (int, float)) and grams > 0 and isinstance(date, str):
            out.append({"date": date[:10], "kg": round(grams / 1000, 2)})
    data = {"weights": sorted(out, key=lambda w: w["date"])}
    _cache[key] = (time.monotonic(), data)
    return data


def _group(type_key: str) -> str:
    k = type_key.lower()
    for group, words in (
        ("swimming", ("swim",)),
        ("running", ("run",)),
        ("cycling", ("cycl", "bik", "ride")),
        ("hiking", ("hik",)),
        ("walking", ("walk",)),
        ("strength", ("strength", "fitness_equipment", "indoor_cardio", "hiit")),
    ):
        if any(w in k for w in words):
            return group
    return "other"


def _activities(start: str, end: str) -> dict:
    key = f"activities:{start}:{end}"
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < RANGE_CACHE_SECONDS:
        return hit[1]
    raw = _with_client(lambda c: c.get_activities_by_date(start, end)) or []
    out = []
    for a in raw:
        type_key = (a.get("activityType") or {}).get("typeKey") or ""
        local = a.get("startTimeLocal") or ""
        if len(local) < 10:
            continue
        duration = a.get("duration")
        out.append({
            "date": local[:10],
            "type": type_key,
            "group": _group(type_key),
            "durationSeconds": int(duration) if isinstance(duration, (int, float)) else None,
        })
    data = {"activities": out}
    _cache[key] = (time.monotonic(), data)
    return data


class Handler(BaseHTTPRequestHandler):
    server_version = "daymark-garmin"
    sys_version = ""

    def log_message(self, fmt, *args):  # keep access logs short, never with headers
        log.info("%s %s", self.command, self.path.split("?")[0])

    def _send(self, status: int, body: dict):
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/health":
            return self._send(200, {"ok": True, "loggedIn": _client is not None})
        if url.path not in ("/daily", "/weight", "/activities"):
            return self._send(404, {"error": "not_found"})

        auth = self.headers.get("authorization", "")
        if not SYNC_TOKEN or not hmac.compare_digest(auth.encode(), f"Bearer {SYNC_TOKEN}".encode()):
            return self._send(401, {"error": "unauthorized"})
        query = parse_qs(url.query)
        if url.path == "/daily":
            date = (query.get("date") or [""])[0]
            if not DATE_RE.match(date):
                return self._send(400, {"error": "invalid_date"})
            fetch = lambda: _daily(date)  # noqa: E731
        else:
            start, end = (query.get("from") or [""])[0], (query.get("to") or [""])[0]
            if not DATE_RE.match(start) or not DATE_RE.match(end) or start > end:
                return self._send(400, {"error": "invalid_range"})
            fetch = (lambda: _weights(start, end)) if url.path == "/weight" else (lambda: _activities(start, end))

        try:
            with _lock:
                return self._send(200, fetch())
        except GarminConnectTooManyRequestsError:
            return self._send(429, {"error": "rate_limited"})
        except GarminConnectAuthenticationError as e:
            log.warning("login failed: %s", e)
            return self._send(502, {"error": "auth"})
        except GarminConnectConnectionError as e:
            log.warning("Garmin unreachable: %s", e)
            return self._send(502, {"error": "unreachable"})
        except Exception:  # noqa: BLE001 - never leak details to the caller
            log.exception("unexpected error")
            return self._send(500, {"error": "server_error"})


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "login":
        _login(interactive=True)
        print(f"Login riuscito: token salvati in {TOKENS}")
        return
    if not SYNC_TOKEN:
        log.error("GARMIN_SYNC_TOKEN is not set: refusing to start")
        sys.exit(1)
    log.info("listening on :%d", PORT)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
