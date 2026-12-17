import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { rateLimit, resetRateLimit } from "@/lib/auth/rate-limit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { sameOrigin } from "@/lib/http";
import { bookInputSchema } from "@/lib/validation/book";
import { syncRequestSchema } from "@/lib/validation/entries";

const req = (headers: Record<string, string>) => new NextRequest("http://daymark.test/api/sync", { method: "POST", headers });

describe("same-origin check (CSRF on route handlers)", () => {
  it("accepts the app's own origin, also behind a proxy", () => {
    expect(sameOrigin(req({ origin: "http://daymark.test", host: "daymark.test" }))).toBe(true);
    expect(sameOrigin(req({ origin: "https://daymark.home.arpa", host: "app:3000", "x-forwarded-host": "daymark.home.arpa" }))).toBe(true);
  });
  it("rejects other origins and garbage", () => {
    expect(sameOrigin(req({ origin: "https://evil.example", host: "daymark.test" }))).toBe(false);
    expect(sameOrigin(req({ origin: "not a url", host: "daymark.test" }))).toBe(false);
  });
  it("without Origin, trusts only Sec-Fetch-Site: same-origin", () => {
    expect(sameOrigin(req({ host: "daymark.test", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(sameOrigin(req({ host: "daymark.test", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(sameOrigin(req({ host: "daymark.test" }))).toBe(false);
  });
});

describe("rate limiter", () => {
  it("blocks after the limit and resets", () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(rateLimit(key, 3, 60_000).ok).toBe(true);
    const blocked = rateLimit(key, 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    resetRateLimit(key);
    expect(rateLimit(key, 3, 60_000).ok).toBe(true);
  });
});

describe("passwords", () => {
  it("hashes with argon2id and verifies", async () => {
    const h = await hashPassword("correct horse battery staple");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "correct horse battery staple")).toBe(true);
    expect(await verifyPassword(h, "wrong password here")).toBe(false);
  });
});

describe("input validation", () => {
  it("only accepts Open Library cover URLs", () => {
    const base = { title: "A book" };
    expect(bookInputSchema.safeParse({ ...base, coverUrl: "https://covers.openlibrary.org/b/id/123-M.jpg" }).success).toBe(true);
    expect(bookInputSchema.safeParse({ ...base, coverUrl: "https://evil.example/x.jpg" }).success).toBe(false);
    expect(bookInputSchema.safeParse({ ...base, coverUrl: "http://169.254.169.254/latest" }).success).toBe(false);
  });
  it("bounds sync batches", () => {
    const entry = { id: crypto.randomUUID(), habitId: crypto.randomUUID(), localDate: "2026-03-01", occurredAt: "2026-03-01T10:00:00+01:00", kind: "add", value: 1 };
    expect(syncRequestSchema.safeParse({ deviceId: "device-123", entries: [entry] }).success).toBe(true);
    expect(syncRequestSchema.safeParse({ deviceId: "device-123", entries: [] }).success).toBe(false);
    expect(syncRequestSchema.safeParse({ deviceId: "device-123", entries: Array(501).fill(entry) }).success).toBe(false);
    expect(syncRequestSchema.safeParse({ deviceId: "device-123", entries: [{ ...entry, value: 1e9 }] }).success).toBe(false);
  });
});
