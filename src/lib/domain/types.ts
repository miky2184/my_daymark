import type { ISODate } from "./dates";
import type { HabitReminder } from "./reminders";
import type { DefaultCategoryKey } from "./templates";

/** Brand hues, used for categories and habit identity (never for status). */
export type BrandColor = "lime" | "lagoon" | "amber" | "ember" | "rose" | "royal" | "indigo" | "violet";

export const BRAND_HEX: Record<BrandColor, string> = {
  lime: "#84CB13",
  lagoon: "#06B5D2",
  amber: "#FEB702",
  ember: "#FF7F2D",
  rose: "#FF3A6C",
  royal: "#2463EB",
  indigo: "#413DC5",
  violet: "#7B4AE2",
};

/** Scoring semantics. See ARCHITECTURE.md §3.1 */
export type HabitType =
  | "boolean"
  | "quantity"
  | "counter"
  | "duration"
  | "checklist"
  | "avoidance"
  | "frequency";

/** Presentation, independent from scoring (ADR-004). */
export type HabitVisual =
  | "water_bottle"
  | "book"
  | "steps_ring"
  | "tooth_slots"
  | "skin_ritual"
  | "plate"
  | "shield_streak"
  | "breath_orb"
  | "week_dots"
  | "moon_sleep"
  | "no_sweets"
  | "no_snacks"
  | "ring";

export type HabitStatus = "active" | "paused" | "archived";

/** Garmin activity groups that can tick a habit by themselves (see services/wearables.ts). */
export const WEARABLE_ACTIVITIES = ["swimming", "running", "cycling", "walking", "hiking", "strength"] as const;
export type WearableActivity = (typeof WEARABLE_ACTIVITIES)[number];

export interface Category {
  id: string;
  /** As stored. Show it with `categoryLabel(c, t)` so system categories follow the UI language. */
  name: string;
  /** Set (by listCategories) on a system category still carrying a default name; its label is then translated. */
  key?: DefaultCategoryKey;
  color: BrandColor;
  icon: string;
}

export interface Slot {
  key: string;
  label: string;
  group?: string;
}

/** Scoring parameters valid over a date range (ADR-003). */
export interface HabitVersion {
  id?: string;
  effectiveFrom: ISODate;
  effectiveTo?: ISODate | null;
  type: HabitType;
  visual: HabitVisual;
  target: number;
  unit: string;
  weekdays?: number[];
  period?: "week";
  slots?: Slot[];
  quickAdds?: number[];
}

export interface HabitPause {
  from: ISODate;
  to?: ISODate | null;
}

/**
 * A habit as the UI sees it: identity + the *current* parameters flattened
 * on top, plus the full version history for date-correct scoring.
 */
export interface Habit {
  id: string;
  name: string;
  description?: string;
  categoryId: string;
  type: HabitType;
  visual: HabitVisual;
  /** Daily target (or per-period target for frequency habits). */
  target: number;
  unit: string;
  color: BrandColor;
  icon: string;
  status: HabitStatus;
  startDate: ISODate;
  /** ISO weekdays (1 = Mon) on which the habit is scheduled. Omitted = every day. */
  weekdays?: number[];
  /** Labelled occurrences (counter) or steps (checklist). */
  slots?: Slot[];
  quickAdds?: number[];
  /** Frequency habits: target per ISO week. */
  period?: "week";
  linkedBookId?: string | null;
  endDate?: ISODate | null;
  /** Push reminders; sent only while the habit is behind (see domain/reminders.ts). */
  reminder?: HabitReminder | null;
  /** Ticked when Garmin records an activity of this group that day (boolean and frequency habits). */
  wearableActivity?: WearableActivity | null;
  categoryName?: string;
  sortOrder?: number;
  versions?: HabitVersion[];
  pauses?: HabitPause[];
}

export type EntryKind = "add" | "set" | "check" | "slot" | "kept" | "violated" | "clear";

/** Append-only progress event. `id` is created on the device (idempotency key). */
export interface ProgressEntry {
  id: string;
  habitId: string;
  localDate: ISODate;
  /** ISO timestamp */
  occurredAt: string;
  kind: EntryKind;
  value?: number | null;
  slotKey?: string | null;
}

export interface ActivityEvent {
  id: string;
  habitId: string;
  /** Minutes since local midnight. */
  minute: number;
  /**
   * What happened, as data: the text is built at render time in the viewer's language
   * (eventLabel in lib/domain/entries.ts), so nothing language-specific crosses the wire.
   */
  kind?: EntryKind;
  value?: number;
  slotKey?: string | null;
  /** Free text: demo-seed input, and events cached on a device before they became structured. */
  label?: string;
}

export interface DayLog {
  value: number;
  done: string[];
  state?: "kept" | "violated";
  events: ActivityEvent[];
}

export type DayLogs = Record<ISODate, Record<string, DayLog>>;

export interface Book {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  status: "to_read" | "reading" | "completed" | "abandoned";
  coverUrl?: string | null;
  startedOn?: ISODate | null;
  finishedOn?: ISODate | null;
  rating?: number | null;
  review?: string | null;
  notes?: string | null;
  isbn13?: string | null;
}

export const emptyLog = (): DayLog => ({ value: 0, done: [], events: [] });
