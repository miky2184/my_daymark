/**
 * Creates a clearly-flagged DEMO account (users.is_demo = true) with a year
 * of generated history. Never touches other accounts. Re-running replaces
 * only the demo account.
 *
 *   npm run db:seed:demo            # password generated, saved to .data/demo-credentials.txt
 *   DEMO_PASSWORD=... npm run db:seed:demo
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { addDays, minutesIntoDay, todayIn } from "../src/lib/domain/dates";
import type { ProgressEntry } from "../src/lib/domain/types";
import * as schema from "../src/lib/db/schema";
import type { DB } from "../src/lib/db/types";
import { demoBook, demoHabits, generateDemoLogs } from "../src/lib/demo/seed";
import { HABIT_TEMPLATES } from "../src/lib/domain/templates";
import { createHabit, listCategories } from "../src/lib/services/habits";
import { uuidv7 } from "../src/lib/services/ids";
import { syncAchievements } from "../src/lib/services/achievements";
import { rebuildAggregates } from "../src/lib/services/tracking";
import { createUser } from "../src/lib/services/users";

const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "demo@daymark.local";
const TZ = "Europe/Rome";
const CATEGORY_NAME: Record<string, string> = {
  health: "Health & Wellness", fitness: "Fitness & Sport", nutrition: "Nutrition", mind: "Mindfulness",
  care: "Personal Care", learning: "Learning & Knowledge", productivity: "Productivity", lifestyle: "Lifestyle",
};

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { max: 4, onnotice: () => {} });
  const db = drizzle(sql, { schema }) as unknown as DB;
  try {
    const existing = await db.select().from(schema.users).where(eq(schema.users.email, DEMO_EMAIL));
    if (existing.length && !existing[0].isDemo) throw new Error(`${DEMO_EMAIL} exists and is not a demo account — refusing to touch it.`);
    if (existing.length) await db.delete(schema.users).where(and(eq(schema.users.id, existing[0].id), eq(schema.users.isDemo, true)));

    const password = process.env.DEMO_PASSWORD ?? randomBytes(12).toString("base64url");
    const userId = await createUser(db, { email: DEMO_EMAIL, password, displayName: "Michele", timezone: TZ, isDemo: true });
    const cats = await listCategories(db, userId);
    const catId = (key: string) => cats.find((c) => c.name === CATEGORY_NAME[key])?.id ?? null;

    const today = todayIn(TZ);
    const book = demoBook(today);
    const bookId = uuidv7();
    await db.insert(schema.books).values({
      id: bookId, userId, title: book.title, authors: [book.author], totalPages: book.totalPages, currentPage: book.currentPage,
      status: "reading", startedOn: book.startedOn ?? null, isbn13: "9780735211292", source: "manual",
    });
    await db.insert(schema.books).values([
      { id: uuidv7(), userId, title: "Deep Work", authors: ["Cal Newport"], totalPages: 296, currentPage: 296, status: "completed", startedOn: addDays(today, -60), finishedOn: addDays(today, -32) },
      { id: uuidv7(), userId, title: "The Body Keeps the Score", authors: ["Bessel van der Kolk"], totalPages: 464, status: "to_read" },
    ]);

    const defs = demoHabits(today);
    const ids = new Map<string, string>();
    for (const h of defs) {
      const tpl = HABIT_TEMPLATES.find((t) => t.visual === h.visual && t.type === h.type);
      const id = await createHabit(db, userId, {
        name: h.name, description: h.description ?? "", categoryId: catId(h.categoryId), type: h.type, visual: h.visual,
        target: h.target, unit: h.unit, icon: h.icon, color: h.color, startDate: h.startDate, endDate: null,
        weekdays: h.weekdays, slots: h.slots, quickAdds: h.quickAdds, linkedBookId: h.linkedBookId ? bookId : null, templateKey: tpl?.key,
      });
      ids.set(h.id, id);
    }

    // History → append-only events (exactly what the app would have recorded).
    const logs = generateDemoLogs(defs, today, minutesIntoDay(TZ));
    const entries: (ProgressEntry & { userId: string })[] = [];
    const at = (date: string, minute: number) => new Date(`${date}T00:00:00Z`).getTime() + (minute - 60) * 60_000; // CET ≈ UTC+1
    for (const [date, day] of Object.entries(logs)) {
      for (const [demoId, log] of Object.entries(day)) {
        const habitId = ids.get(demoId)!;
        const def = defs.find((d) => d.id === demoId)!;
        const minute = log.events[0]?.minute ?? 20 * 60;
        const base = (i: number) => ({ id: crypto.randomUUID(), userId, habitId, localDate: date, occurredAt: new Date(at(date, minute) + i * 60_000).toISOString() });
        if (date === today && log.events.length && (def.type === "quantity" || def.type === "duration")) {
          log.events.forEach((ev, i) => {
            const v = Number((ev.label ?? "").replace(/[^\d]/g, "")) || log.value;
            entries.push({ ...base(i), occurredAt: new Date(at(date, ev.minute)).toISOString(), kind: "add", value: v });
          });
          continue;
        }
        switch (def.type) {
          case "quantity":
          case "duration":
            if (log.value > 0) entries.push({ ...base(0), kind: "add", value: log.value });
            break;
          case "counter":
          case "checklist":
            log.done.forEach((k, i) => entries.push({ ...base(i), kind: "slot", slotKey: k, value: 1 }));
            break;
          case "boolean":
          case "frequency":
            if (log.value >= 1) entries.push({ ...base(0), kind: "check", value: 1 });
            break;
          case "avoidance":
            if (log.state) entries.push({ ...base(0), kind: log.state });
            break;
        }
      }
    }
    for (let i = 0; i < entries.length; i += 1000) {
      await db.insert(schema.progressEntries).values(
        entries.slice(i, i + 1000).map((e) => ({ ...e, occurredAt: new Date(e.occurredAt), value: e.value ?? null, slotKey: e.slotKey ?? null, source: "demo-seed" })),
      );
    }
    const { days } = await rebuildAggregates(db, { id: userId, timezone: TZ }, today);

    // Reading sessions for the linked book since it was started (library history).
    const readingId = [...ids.entries()].find(([demoId]) => defs.find((d) => d.id === demoId)?.linkedBookId)?.[1];
    if (readingId && book.startedOn) {
      const pageEntries = entries.filter((e) => e.habitId === readingId && e.kind === "add" && e.localDate >= book.startedOn!).sort((x, y) => (x.occurredAt < y.occurredAt ? -1 : 1));
      const total = pageEntries.reduce((a, e) => a + Number(e.value ?? 0), 0);
      let page = Math.max(0, book.currentPage - total);
      const sessions = pageEntries.map((e) => {
        const from = page;
        page = Math.min(book.totalPages, page + Number(e.value ?? 0));
        return { id: uuidv7(), userId, bookId, localDate: e.localDate, pagesRead: page - from, fromPage: from, toPage: page, progressEntryId: e.id };
      });
      if (sessions.length) await db.insert(schema.readingSessions).values(sessions);
    }
    await syncAchievements(db, { id: userId, timezone: TZ }, today);

    mkdirSync(".data", { recursive: true });
    writeFileSync(".data/demo-credentials.txt", `email=${DEMO_EMAIL}\npassword=${password}\n`, { mode: 0o600 });
    console.log(`✓ demo account seeded: ${defs.length} habits, ${entries.length} events, ${days} day aggregates`);
    console.log("  credentials written to .data/demo-credentials.txt (gitignored)");
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error("✗ seed failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
