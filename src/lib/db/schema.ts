/**
 * My Daymark — database schema (Drizzle / PostgreSQL).
 * Design notes: ARCHITECTURE.md §4. Key ideas:
 *  - habit parameters are versioned (habit_versions + habit_schedules);
 *  - progress_entries are append-only events with client-generated ids;
 *  - daily_progress is a rebuildable aggregate carrying the day's snapshot.
 */
import { sql } from "drizzle-orm";
import type { GoalKind, GoalPeriod, GoalSource, GoalStatus } from "../domain/goals";
import type { HabitReminder } from "../domain/reminders";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
/** numeric as JS number (values are small; precision 12,2 is plenty for ml/steps/pages). */
const num = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });

export const habitTypeEnum = pgEnum("habit_type", ["boolean", "quantity", "counter", "duration", "checklist", "avoidance", "frequency"]);
export const habitStatusEnum = pgEnum("habit_status", ["active", "paused", "archived"]);
export const entryKindEnum = pgEnum("entry_kind", ["add", "set", "check", "slot", "kept", "violated", "clear"]);
export const bookStatusEnum = pgEnum("book_status", ["to_read", "reading", "completed", "abandoned"]);
export const themeEnum = pgEnum("theme", ["system", "light", "dark"]);

/* ------------------------------------------------------------------ users & auth */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    displayName: text("display_name").notNull(),
    timezone: text("timezone").notNull().default("Europe/Rome"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_lower_uq").on(sql`lower(${t.email})`)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** sha-256 of the random token; the token itself only lives in the cookie. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("sessions_token_hash_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  theme: themeEnum("theme").notNull().default("system"),
  weekStart: smallint("week_start").notNull().default(1),
  dayCompleteThreshold: real("day_complete_threshold").notNull().default(1),
  locale: text("locale").notNull().default("en-GB"),
  /** "HH:MM" local time of the evening nudge about habits still open; null = off. */
  eveningReminder: text("evening_reminder"),
  /** Push "your weekly / monthly summary is ready" (Monday and the 1st, 09:00). */
  summaryPush: boolean("summary_push").notNull().default(true),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------------------------ habits */

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    icon: text("icon").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("categories_user_name_uq").on(t.userId, t.name)],
);

export const books = pgTable(
  "books",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    authors: text("authors").array().notNull().default(sql`'{}'::text[]`),
    isbn13: text("isbn13"),
    coverUrl: text("cover_url"),
    totalPages: integer("total_pages"),
    currentPage: integer("current_page").notNull().default(0),
    status: bookStatusEnum("status").notNull().default("to_read"),
    startedOn: date("started_on"),
    finishedOn: date("finished_on"),
    rating: smallint("rating"),
    review: text("review"),
    notes: text("notes"),
    source: text("source").notNull().default("manual"),
    externalId: text("external_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("books_user_status_idx").on(t.userId, t.status),
    check("books_rating_ck", sql`${t.rating} is null or ${t.rating} between 1 and 5`),
    check("books_pages_ck", sql`${t.currentPage} >= 0 and (${t.totalPages} is null or ${t.totalPages} > 0)`),
  ],
);

export const habits = pgTable(
  "habits",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description"),
    icon: text("icon").notNull(),
    color: text("color").notNull(),
    status: habitStatusEnum("status").notNull().default("active"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    sortOrder: integer("sort_order").notNull().default(0),
    linkedBookId: uuid("linked_book_id").references(() => books.id, { onDelete: "set null" }),
    templateKey: text("template_key"),
    /** Push reminders (fixed times or every N hours), sent only while the habit is behind; null = none. */
    reminder: jsonb("reminder").$type<HabitReminder>(),
    /** Ticked automatically when Garmin records an activity of this group that day (e.g. "swimming"). */
    wearableActivity: text("wearable_activity"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("habits_user_status_idx").on(t.userId, t.status),
    check("habits_dates_ck", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
  ],
);

/** Versioned scoring parameters: a target change never rewrites history (ADR-003). */
export const habitVersions = pgTable(
  "habit_versions",
  {
    id: uuid("id").primaryKey(),
    habitId: uuid("habit_id").notNull().references(() => habits.id, { onDelete: "cascade" }),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    type: habitTypeEnum("type").notNull(),
    visual: text("visual").notNull(),
    target: num("target").notNull(),
    unit: text("unit").notNull().default(""),
    /** Type-specific options validated by Zod: { slots?, quickAdds? } */
    config: jsonb("config").$type<{ slots?: { key: string; label: string; group?: string }[]; quickAdds?: number[] }>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("habit_versions_habit_from_uq").on(t.habitId, t.effectiveFrom),
    check("habit_versions_range_ck", sql`${t.effectiveTo} is null or ${t.effectiveTo} >= ${t.effectiveFrom}`),
    check("habit_versions_target_ck", sql`${t.target} > 0`),
  ],
);

/** When a version is expected: every day, given weekdays, or N times per period. */
export const habitSchedules = pgTable(
  "habit_schedules",
  {
    habitVersionId: uuid("habit_version_id").primaryKey().references(() => habitVersions.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["daily", "weekdays", "frequency"] }).notNull(),
    weekdays: smallint("weekdays").array(),
    period: text("period", { enum: ["week"] }),
    periodTarget: integer("period_target"),
  },
  (t) => [check("habit_schedules_period_ck", sql`${t.kind} <> 'frequency' or (${t.period} is not null and ${t.periodTarget} > 0)`)],
);

export const habitPauses = pgTable(
  "habit_pauses",
  {
    id: uuid("id").primaryKey(),
    habitId: uuid("habit_id").notNull().references(() => habits.id, { onDelete: "cascade" }),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date"),
    createdAt: createdAt(),
  },
  (t) => [index("habit_pauses_habit_idx").on(t.habitId)],
);

/* ------------------------------------------------------------------ tracking */

/** Append-only events. `id` is generated by the client = idempotency key for offline sync. */
export const progressEntries = pgTable(
  "progress_entries",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    habitId: uuid("habit_id").notNull().references(() => habits.id, { onDelete: "cascade" }),
    localDate: date("local_date").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    kind: entryKindEnum("kind").notNull(),
    value: num("value"),
    slotKey: text("slot_key"),
    note: text("note"),
    source: text("source").notNull().default("web"),
    deviceId: text("device_id"),
    createdAt: createdAt(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("progress_entries_habit_date_idx").on(t.habitId, t.localDate), index("progress_entries_user_date_idx").on(t.userId, t.localDate)],
);

/** Aggregate per habit per day + snapshot of the parameters that applied that day. */
export const dailyProgress = pgTable(
  "daily_progress",
  {
    habitId: uuid("habit_id").notNull().references(() => habits.id, { onDelete: "cascade" }),
    localDate: date("local_date").notNull(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    habitVersionId: uuid("habit_version_id").references(() => habitVersions.id, { onDelete: "set null" }),
    scheduled: boolean("scheduled").notNull(),
    typeSnapshot: habitTypeEnum("type_snapshot").notNull(),
    targetSnapshot: num("target_snapshot").notNull(),
    unitSnapshot: text("unit_snapshot").notNull().default(""),
    value: num("value").notNull().default(0),
    done: text("done").array().notNull().default(sql`'{}'::text[]`),
    state: text("state", { enum: ["kept", "violated"] }),
    ratio: real("ratio").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.habitId, t.localDate] }), index("daily_progress_user_date_idx").on(t.userId, t.localDate)],
);

/** Cache, rebuildable from daily_progress. */
export const habitStreaks = pgTable("habit_streaks", {
  habitId: uuid("habit_id").primaryKey().references(() => habits.id, { onDelete: "cascade" }),
  currentLength: integer("current_length").notNull().default(0),
  bestLength: integer("best_length").notNull().default(0),
  unit: text("unit", { enum: ["days", "weeks"] }).notNull().default("days"),
  lastViolationDate: date("last_violation_date"),
  computedThrough: date("computed_through").notNull(),
  updatedAt: updatedAt(),
});

export const readingSessions = pgTable(
  "reading_sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
    localDate: date("local_date").notNull(),
    pagesRead: integer("pages_read").notNull(),
    fromPage: integer("from_page"),
    toPage: integer("to_page"),
    minutes: integer("minutes"),
    progressEntryId: uuid("progress_entry_id").references(() => progressEntries.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("reading_sessions_book_idx").on(t.bookId, t.localDate), uniqueIndex("reading_sessions_entry_uq").on(t.progressEntryId)],
);

/* ------------------------------------------------------------------ gamification (engine in Phase 5) */

export const achievements = pgTable("achievements", {
  id: uuid("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  tier: text("tier").notNull().default("bronze"),
  icon: text("icon").notNull(),
  rule: jsonb("rule").notNull().default({}),
});

export const userAchievements = pgTable(
  "user_achievements",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    achievementId: uuid("achievement_id").notNull().references(() => achievements.id, { onDelete: "cascade" }),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
    context: jsonb("context").notNull().default({}),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementId] })],
);

/* ------------------------------------------------------------------ notifications */

/** Web Push subscriptions, one per browser/device. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_uq").on(t.endpoint), index("push_subscriptions_user_idx").on(t.userId)],
);

/** One row per notification sent: makes each reminder fire at most once a day. */
export const notificationLog = pgTable(
  "notification_log",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    localDate: date("local_date").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key, t.localDate] })],
);

/** Personal tokens for iOS Shortcuts and similar: they can only log progress (POST /api/log). */
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** sha-256 of the token; the token itself is shown once, on creation. */
    tokenHash: text("token_hash").notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("api_tokens_token_hash_uq").on(t.tokenHash), index("api_tokens_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ goals */

/** Outcomes the habits lead to (see domain/goals.ts): reach a value, or put an amount together each period. */
export const goals = pgTable(
  "goals",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<GoalKind>().notNull(),
    unit: text("unit").notNull().default(""),
    color: text("color").notNull(),
    source: text("source").$type<GoalSource>().notNull().default("manual"),
    startValue: num("start_value"),
    targetValue: num("target_value").notNull(),
    rate: num("rate"),
    period: text("period").$type<GoalPeriod>(),
    startDate: date("start_date").notNull(),
    habitIds: jsonb("habit_ids").$type<string[]>().notNull().default([]),
    status: text("status").$type<GoalStatus>().notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("goals_user_idx").on(t.userId, t.status),
    check("goals_kind_ck", sql`${t.kind} in ('target', 'accumulate')`),
    check("goals_source_ck", sql`${t.source} in ('manual', 'garmin_weight')`),
    check("goals_shape_ck", sql`(${t.kind} = 'target' and ${t.startValue} is not null) or (${t.kind} = 'accumulate' and ${t.period} in ('week', 'month'))`),
  ],
);

/** Readings (target goals) or amounts (accumulate goals). Garmin weigh-ins: one per day, updated in place. */
export const goalEntries = pgTable(
  "goal_entries",
  {
    id: uuid("id").primaryKey(),
    goalId: uuid("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    localDate: date("local_date").notNull(),
    value: num("value").notNull(),
    source: text("source").$type<"manual" | "garmin">().notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [
    index("goal_entries_goal_date_idx").on(t.goalId, t.localDate),
    uniqueIndex("goal_entries_garmin_day_uq").on(t.goalId, t.localDate).where(sql`${t.source} = 'garmin'`),
  ],
);
