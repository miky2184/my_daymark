/**
 * The message catalogue. English is the source of truth: every other language is typed
 * against it, so a missing or extra string is a compile error.
 *
 * Each area file owns distinct top-level keys:
 *   core.ts      shell, auth, settings, pwa
 *   tracking.ts  today, tracking, dashboard, achievements, activity
 *   habits.ts    habits, habitForm, templates, categories, habitTypes
 *   library.ts   library, analytics
 *   engage.ts    notifications, reminders, quick, summary, shortcuts
 *   goals.ts     goals
 * Strings may be functions for plurals and interpolation; they never leave the process
 * that renders them (the client provider receives only the locale).
 */
import type { Locale } from "../config";
import * as common from "./common";
import * as core from "./core";
import * as engage from "./engage";
import * as goals from "./goals";
import * as habits from "./habits";
import * as library from "./library";
import * as tracking from "./tracking";

const en = { common: common.en, ...core.en, ...tracking.en, ...habits.en, ...library.en, ...engage.en, ...goals.en };
export type Messages = typeof en;

const it: Messages = { common: common.it, ...core.it, ...tracking.it, ...habits.it, ...library.it, ...engage.it, ...goals.it };

const catalogue: Record<Locale, Messages> = { en, it };

export function getMessages(locale: Locale): Messages {
  return catalogue[locale];
}
