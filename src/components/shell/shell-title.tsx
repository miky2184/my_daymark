"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/messages";

/** Route → title in the account language. Most specific patterns first. */
const TITLES: [RegExp, (t: Messages) => string][] = [
  [/^\/habits\/new$/, (t) => t.habits.newHabit],
  [/^\/habits\/[^/]+\/edit$/, (t) => t.habits.editHabit],
  [/^\/habits\/[^/]+$/, (t) => t.habits.detailTitle],
  [/^\/habits$/, (t) => t.habits.title],
  [/^\/goals\/new$/, (t) => t.goals.newGoal],
  [/^\/goals\/[^/]+\/edit$/, (t) => t.goals.editGoal],
  [/^\/goals\/[^/]+$/, (t) => t.goals.detailTitle],
  [/^\/goals$/, (t) => t.goals.title],
  [/^\/library\/add$/, (t) => t.library.add.title],
  [/^\/library\/[^/]+$/, (t) => t.library.detail.metaTitle],
  [/^\/library$/, (t) => t.library.title],
  [/^\/dashboard$/, (t) => t.dashboard.title],
  [/^\/analytics$/, (t) => t.analytics.title],
  [/^\/summary$/, (t) => t.summary.title],
  [/^\/quick$/, (t) => t.quick.title],
  [/^\/settings$/, (t) => t.settings.title],
  [/^\/(today)?$/, (t) => t.today.title],
];

/**
 * Page titles in the user's language. Server metadata stays static (English) so pages keep
 * prerendering with Cache Components; this runs after Next applies it and after a language change.
 */
export function ShellTitle() {
  const pathname = usePathname();
  const { t } = useI18n();
  useEffect(() => {
    const match = TITLES.find(([re]) => re.test(pathname));
    if (match) document.title = `${match[1](t)} · ${t.common.appName}`;
  }, [pathname, t]);
  return null;
}
