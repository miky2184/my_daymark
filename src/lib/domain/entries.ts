/**
 * Folding progress events into a day's log. The same function runs on the
 * server (authoritative aggregate) and on the client (optimistic update),
 * so both always agree. Order: occurredAt, then id — deterministic no matter
 * in which order events arrive (offline sync).
 */
import type { Format } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { emptyLog, type ActivityEvent, type DayLog, type Habit, type ProgressEntry } from "./types";

export function compareEntries(a: ProgressEntry, b: ProgressEntry) {
  return a.occurredAt === b.occurredAt ? (a.id < b.id ? -1 : 1) : a.occurredAt < b.occurredAt ? -1 : 1;
}

export function applyEntry(log: DayLog, e: ProgressEntry, minute: number): DayLog {
  const next: DayLog = { value: log.value, done: log.done, state: log.state, events: log.events };
  const v = Number(e.value ?? 0);
  switch (e.kind) {
    case "add":
      next.value = Math.max(0, log.value + v);
      break;
    case "set":
    case "check":
      next.value = Math.max(0, v);
      break;
    case "slot": {
      const key = e.slotKey ?? "";
      const has = log.done.includes(key);
      if (v >= 1 && !has) next.done = [...log.done, key];
      if (v < 1 && has) next.done = log.done.filter((k) => k !== key);
      break;
    }
    case "kept":
    case "violated":
      next.state = e.kind;
      break;
    case "clear":
      next.state = undefined;
      break;
  }
  if (isVisibleEntry(e)) next.events = [...log.events, { id: e.id, habitId: e.habitId, minute, kind: e.kind, value: v, slotKey: e.slotKey ?? null }];
  return next;
}

/** `habit` is kept for API stability: events are structured, their text is built at render time. */
export function foldEntries(_habit: Habit, entries: ProgressEntry[], minuteOf: (e: ProgressEntry) => number): DayLog {
  return [...entries].sort(compareEntries).reduce((log, e) => applyEntry(log, e, minuteOf(e)), emptyLog());
}

/** Whether an event shows in the activity timeline (undo, unchecks and clears don't). */
export function isVisibleEntry(e: Pick<ProgressEntry, "kind" | "value">): boolean {
  const v = Number(e.value ?? 0);
  switch (e.kind) {
    case "add":
      return v > 0;
    case "check":
    case "slot":
      return v >= 1;
    case "clear":
      return false;
    default:
      return true;
  }
}

/**
 * Human label for the activity timeline, in the viewer's language. `habit` should be the
 * version in force that day (habitAt). Events without a kind (cached before events became
 * structured) fall back to their stored text.
 */
export function eventLabel(habit: Habit, ev: ActivityEvent, t: Messages, f: Format): string {
  if (!ev.kind) return ev.label ?? "";
  const v = Number(ev.value ?? 0);
  const a = t.activity;
  switch (ev.kind) {
    case "add":
      if (habit.visual === "book") return a.readPages(v, f.number(v));
      return `+${f.number(v)} ${habit.unit}`.trim();
    case "set":
      return a.setTo(f.number(v), habit.unit);
    case "check":
      return habit.type === "frequency" ? a.loggedSession : a.markedDone;
    case "slot": {
      const s = habit.slots?.find((x) => x.key === ev.slotKey);
      return s ? `${s.group ? `${s.group} · ` : ""}${s.label}` : a.stepDone;
    }
    case "kept":
      return a.keptToday;
    case "violated":
      return a.slipNoted;
    case "clear":
      return "";
  }
}

/** Amount of an "add" event (> 0), else 0. Reads legacy "+250 ml" text for old cached events. */
export function addedAmount(ev: ActivityEvent): number {
  if (ev.kind) return ev.kind === "add" ? Math.max(0, Number(ev.value ?? 0)) : 0;
  return ev.label?.startsWith("+") ? Number(ev.label.replace(/[^\d]/g, "")) || 0 : 0;
}

/** The event that cancels `e` given the log state before it (used for Undo). */
export function inverseEntry(e: ProgressEntry, before: { value: number; done: string[]; state?: "kept" | "violated" }, newId: string, occurredAt: string): ProgressEntry {
  const base = { id: newId, habitId: e.habitId, localDate: e.localDate, occurredAt };
  switch (e.kind) {
    case "add":
      return { ...base, kind: "add", value: -Number(e.value ?? 0) };
    case "set":
    case "check":
      return { ...base, kind: e.kind, value: before.value };
    case "slot":
      return { ...base, kind: "slot", slotKey: e.slotKey, value: before.done.includes(e.slotKey ?? "") ? 1 : 0 };
    default:
      return { ...base, kind: before.state ?? "clear" };
  }
}
