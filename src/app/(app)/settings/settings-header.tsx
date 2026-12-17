"use client";

import { useI18n } from "@/lib/i18n/client";

export function SettingsHeader() {
  const { t } = useI18n();
  return (
    <header className="px-1">
      <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.settings.heading}</h1>
      <p className="mt-1 text-sm text-muted">{t.settings.intro}</p>
    </header>
  );
}
