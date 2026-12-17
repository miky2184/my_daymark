/**
 * "I drank a glass of water" from outside the app (iOS Shortcuts, Siri): one call logs
 * one thing for today and answers with a short sentence to show as a notification.
 */
import { minutesIntoDay, todayIn } from "@/lib/domain/dates";
import { pickSlot } from "@/lib/domain/reminders";
import { habitAt, habitRatio, isLive } from "@/lib/domain/scoring";
import { emptyLog, type DayLog, type Habit, type ProgressEntry } from "@/lib/domain/types";
import type { DB } from "@/lib/db/types";
import type { Locale } from "@/lib/i18n/config";
import { getFormat } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { loadHabits } from "./habits";
import { uuidv7 } from "./ids";
import { loadLogs, recordEntries } from "./tracking";

export interface QuickLogInput {
  /** Habit id, or its name (case and accents ignored). */
  habit: string;
  /** Amount to add (or hours of sleep); defaults to the habit's first quick amount, else 1. */
  amount?: number;
  /** A specific slot/step key; default: the one that fits the time of day. */
  slot?: string;
  /** Avoidance habits; default "kept". */
  state?: "kept" | "violated";
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function quickLog(db: DB, user: { id: string; timezone: string; locale: Locale }, input: QuickLogInput, now = new Date()): Promise<{ status: number; message: string }> {
  const t = getMessages(user.locale).shortcuts.api;
  const f = getFormat(user.locale);
  const today = todayIn(user.timezone, now);
  const all = (await loadHabits(db, user.id)).filter((h) => h.status === "active");
  const found = UUID_RE.test(input.habit) ? all.find((h) => h.id === input.habit.toLowerCase()) : all.filter((h) => fold(h.name) === fold(input.habit))[0];
  if (!found) return { status: 404, message: t.unknownHabit(input.habit) };
  if (!isLive(found, today)) return { status: 409, message: t.notLive(found.name) };
  const h = habitAt(found, today);
  const log = (await loadLogs(db, user, [found], today, 1))[today]?.[found.id] ?? emptyLog();

  const entry = (kind: ProgressEntry["kind"], value: number | null, slotKey: string | null = null): ProgressEntry => ({
    id: uuidv7(),
    habitId: found.id,
    localDate: today,
    occurredAt: now.toISOString(),
    kind,
    value,
    slotKey,
  });

  let e: ProgressEntry;
  let slotLabel: string | undefined;
  if (h.slots?.length && (h.type === "counter" || h.type === "checklist")) {
    const key = input.slot ?? pickSlot(h, log, minutesIntoDay(user.timezone, now));
    if (!key) return { status: 200, message: t.alreadyDone(h.name) };
    const slot = h.slots.find((s) => s.key === key);
    if (!slot) return { status: 400, message: t.unknownSlot(h.name, h.slots.map((s) => s.key).join(", ")) };
    if (log.done.includes(key)) return { status: 200, message: t.alreadyDone(`${h.name} (${slot.label})`) };
    slotLabel = slot.label;
    e = entry("slot", 1, key);
  } else if (h.type === "quantity" || h.type === "duration" || h.type === "counter") {
    if (h.visual === "moon_sleep") {
      if (!input.amount) return { status: 400, message: t.amountNeeded(h.name) };
      e = entry("set", input.amount);
    } else e = entry("add", input.amount ?? h.quickAdds?.[0] ?? 1);
  } else if (h.type === "avoidance") {
    e = entry(input.state ?? "kept", null);
  } else {
    // boolean, frequency: one "done" a day.
    if (log.value >= 1) return { status: 200, message: t.alreadyDone(h.name) };
    e = entry("check", 1);
  }

  const result = await recordEntries(db, user, [e], { today, source: "shortcut" });
  const day = result.days.find((d) => d.habitId === found.id)?.log;
  if (!result.accepted.length || !day) return { status: 409, message: t.failed(h.name) };
  return { status: 200, message: describe(h, day, slotLabel, t, f) };
}

function describe(h: Habit, log: DayLog, slotLabel: string | undefined, t: ReturnType<typeof getMessages>["shortcuts"]["api"], f: ReturnType<typeof getFormat>) {
  const reached = habitRatio(h, log) >= 1 && h.type !== "avoidance" ? t.goalReached : "";
  if (slotLabel) return t.logged(h.name, `${slotLabel} · ${log.done.length} / ${h.slots!.length}`) + reached;
  if (h.type === "quantity" || h.type === "duration" || h.type === "counter") return t.logged(h.name, `${f.number(log.value)} / ${f.number(h.target)} ${h.unit}`.trim()) + reached;
  if (h.type === "avoidance") return t.logged(h.name, log.state === "violated" ? t.violated : t.kept);
  return t.logged(h.name, t.done) + reached;
}
