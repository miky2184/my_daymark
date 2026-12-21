import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Google Health client against canned API answers (no network). */
type Handler = (url: string, init: RequestInit) => { status?: number; body: unknown };

let calls: { url: string; init: RequestInit }[] = [];
function mockFetch(handler: Handler) {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const { status = 200, body } = handler(url, init);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
}

const tokenOk = { access_token: "at", expires_in: 3599 };

async function load() {
  vi.resetModules();
  delete (globalThis as { __daymarkGoogleToken?: unknown }).__daymarkGoogleToken;
  return import("@/lib/services/wearables-google");
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://u:p@localhost:5432/x");
  vi.stubEnv("GOOGLE_HEALTH_CLIENT_ID", "id");
  vi.stubEnv("GOOGLE_HEALTH_CLIENT_SECRET", "secret");
  vi.stubEnv("GOOGLE_HEALTH_REFRESH_TOKEN", "rt");
  vi.stubEnv("GOOGLE_HEALTH_DAYMARK_EMAIL", "me@example.com");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Google Health client", () => {
  it("reads daily steps, the main sleep by wake-up date and the last device sync", async () => {
    mockFetch((url) => {
      if (url.includes("oauth2")) return { body: tokenOk };
      if (url.includes("steps/dataPoints:dailyRollUp"))
        return {
          body: {
            rollupDataPoints: [
              { civilStartTime: { date: { year: 2026, month: 12, day: 21 } }, steps: { countSum: "2581" } },
              { civilStartTime: { date: { year: 2026, month: 12, day: 20 } }, steps: { countSum: "10342" } },
              { civilStartTime: { date: { year: 2026, month: 12, day: 19 } } },
            ],
          },
        };
      if (url.includes("sleep/dataPoints:reconcile"))
        return {
          body: {
            dataPoints: [
              // Night 20→21 in Rome: ends 06:40 local (05:40Z, +1h).
              { sleep: { interval: { endTime: "2026-12-21T05:40:00Z", endUtcOffset: "3600s" }, metadata: { mainSleep: true }, summary: { minutesAsleep: "412" } } },
              // A nap the same day, longer than nothing but not the main sleep.
              { sleep: { interval: { endTime: "2026-12-20T14:30:00Z", endUtcOffset: "3600s" }, metadata: { mainSleep: false }, summary: { minutesAsleep: "35" } } },
              { sleep: { interval: { endTime: "2026-12-20T06:00:00Z", endUtcOffset: "3600s" }, metadata: { mainSleep: true }, summary: { minutesAsleep: "390" } } },
            ],
          },
        };
      if (url.includes("pairedDevices")) return { body: { pairedDevices: [{ lastSyncTime: "2026-12-21T09:10:00Z" }, { lastSyncTime: "2026-12-20T22:00:00Z" }] } };
      return { status: 404, body: {} };
    });
    const g = await load();
    expect(g.googleConfigured()).toBe(true);
    const r = await g.fetchGoogleDays(["2026-12-21", "2026-12-20", "2026-12-19"], new Set(["steps", "sleep"]));
    expect(r.days.get("2026-12-21")).toEqual({ steps: 2581, sleepSeconds: 412 * 60 });
    expect(r.days.get("2026-12-20")).toEqual({ steps: 10342, sleepSeconds: 390 * 60 });
    expect(r.days.get("2026-12-19")).toEqual({ steps: null, sleepSeconds: null });
    expect(r.lastSync).toBe("2026-12-21T09:10:00Z");

    const rollup = calls.find((c) => c.url.includes("dailyRollUp"))!;
    expect(JSON.parse(String(rollup.init.body))).toMatchObject({
      range: { start: { date: { year: 2026, month: 12, day: 19 } }, end: { date: { year: 2026, month: 12, day: 22 } } },
      windowSizeDays: 1,
    });
    const sleep = calls.find((c) => c.url.includes("reconcile"))!;
    expect(new URL(sleep.url).searchParams.get("filter")).toBe('sleep.interval.civil_end_time >= "2026-12-19" AND sleep.interval.civil_end_time < "2026-12-22"');
    // One token refresh for the whole pass.
    expect(calls.filter((c) => c.url.includes("oauth2"))).toHaveLength(1);
  });

  it("skips the calls for metrics no habit uses and tolerates a missing device scope", async () => {
    mockFetch((url) => {
      if (url.includes("oauth2")) return { body: tokenOk };
      if (url.includes("dailyRollUp")) return { body: { rollupDataPoints: [] } };
      if (url.includes("pairedDevices")) return { status: 403, body: { error: { code: 403, status: "PERMISSION_DENIED", details: [{ reason: "MISSING_OAUTH_SCOPE" }] } } };
      return { status: 500, body: {} };
    });
    const g = await load();
    const r = await g.fetchGoogleDays(["2026-12-21"], new Set(["steps"]));
    expect(r.lastSync).toBeNull();
    expect(calls.some((c) => c.url.includes("sleep"))).toBe(false);
  });

  it("maps a revoked token to auth and a throttled API to rate_limited", async () => {
    mockFetch(() => ({ status: 400, body: { error: "invalid_grant" } }));
    let g = await load();
    await expect(g.fetchGoogleDays(["2026-12-21"], new Set(["steps"]))).rejects.toMatchObject({ source: "google", code: "auth" });

    mockFetch((url) => (url.includes("oauth2") ? { body: tokenOk } : { status: 429, body: { error: { code: 429, status: "RESOURCE_EXHAUSTED" } } }));
    g = await load();
    await expect(g.fetchGoogleDays(["2026-12-21"], new Set(["steps"]))).rejects.toMatchObject({ source: "google", code: "rate_limited" });

    mockFetch((url) => (url.includes("oauth2") ? { body: tokenOk } : { status: 400, body: { error: { code: 400, details: [{ reason: "ACCOUNT_NOT_LINKED" }] } } }));
    g = await load();
    await expect(g.fetchGoogleDays(["2026-12-21"], new Set(["steps"]))).rejects.toMatchObject({ code: "auth" });
  });
});
