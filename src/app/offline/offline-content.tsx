"use client";

import { LogoMark } from "@/components/brand/logo";
import { useI18n } from "@/lib/i18n/client";
import { RetryButton } from "./retry-button";

/** Outside any I18nProvider: useI18n reads the locale cookie after hydration. */
export function OfflineContent() {
  const { t } = useI18n();
  return (
    <div className="max-w-sm text-center">
      <LogoMark size={56} className="mx-auto" />
      <h1 className="mt-6 font-display text-2xl font-semibold tracking-tight">{t.pwa.offline.pageTitle}</h1>
      <p className="mt-2 text-sm text-muted">{t.pwa.offline.pageBody}</p>
      <div className="mt-6 flex justify-center gap-2">
        <a href="/today" className="inline-flex h-10 items-center rounded-full bg-royal px-5 text-sm font-semibold text-white">
          {t.pwa.offline.goToToday}
        </a>
        <RetryButton />
      </div>
    </div>
  );
}
