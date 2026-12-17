/**
 * Post-deploy smoke test: read-only HTTP checks against a running instance.
 *   npm run smoke -- http://127.0.0.1:3100
 * Writes nothing and needs no credentials.
 */
const base = (process.argv[2] ?? process.env.BASE_URL ?? "http://127.0.0.1:3100").replace(/\/$/, "");
let failures = 0;

async function check(name: string, fn: () => Promise<string | void>) {
  try {
    const note = await fn();
    console.log(`  ✓ ${name}${note ? ` (${note})` : ""}`);
  } catch (e) {
    failures++;
    console.log(`  ✗ ${name}: ${e instanceof Error ? e.message : e}`);
  }
}

function expect(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const get = (path: string, init?: RequestInit) => fetch(base + path, { redirect: "manual", ...init });

async function main() {
  console.log(`Smoke test: ${base}`);

  await check("health endpoint reports the database is up", async () => {
    const r = await get("/api/health");
    expect(r.status === 200, `status ${r.status}`);
    const body = (await r.json()) as { status?: string };
    expect(body.status === "ok", `body ${JSON.stringify(body)}`);
  });

  await check("login page renders with security headers", async () => {
    const r = await get("/login");
    expect(r.status === 200, `status ${r.status}`);
    const csp = r.headers.get("content-security-policy") ?? "";
    expect(csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"), "CSP missing or incomplete");
    expect(r.headers.get("x-content-type-options") === "nosniff", "nosniff missing");
    // A reverse proxy may substitute its own SAMEORIGIN; CSP frame-ancestors above is the real guard.
    const xfo = (r.headers.get("x-frame-options") ?? "").toUpperCase();
    expect(xfo === "DENY" || xfo === "SAMEORIGIN", `X-Frame-Options missing or invalid (${xfo || "none"})`);
    expect(!r.headers.get("x-powered-by"), "X-Powered-By should be hidden");
    expect((await r.text()).includes("Welcome back"), "login form not found");
  });

  await check("pages require a session", async () => {
    const r = await get("/today");
    expect(r.status === 307 || r.status === 302, `status ${r.status}`);
    expect((r.headers.get("location") ?? "").includes("/login"), `redirects to ${r.headers.get("location")}`);
  });

  await check("sync API rejects anonymous writes", async () => {
    const r = await get("/api/sync", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: "{}" });
    expect(r.status === 401, `status ${r.status}`);
  });

  await check("book search API requires a session", async () => {
    const r = await get("/api/books/search?q=test");
    expect(r.status === 401, `status ${r.status}`);
  });

  await check("PWA manifest and service worker are served", async () => {
    const m = await get("/manifest.webmanifest");
    expect(m.status === 200, `manifest status ${m.status}`);
    const manifest = (await m.json()) as { name?: string };
    expect(manifest.name === "My Daymark", "unexpected manifest");
    const sw = await get("/sw.js");
    expect(sw.status === 200, `sw status ${sw.status}`);
    expect((sw.headers.get("cache-control") ?? "").includes("no-cache"), "sw.js must not be cached");
  });

  await check("offline fallback page is public", async () => {
    const r = await get("/offline");
    expect(r.status === 200, `status ${r.status}`);
  });

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
}

void main();
