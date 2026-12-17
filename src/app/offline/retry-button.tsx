"use client";

import { useI18n } from "@/lib/i18n/client";

export function RetryButton() {
  const { t } = useI18n();
  return (
    <button onClick={() => location.reload()} className="inline-flex h-10 items-center rounded-full bg-surface-2 px-5 text-sm font-medium">
      {t.common.retry}
    </button>
  );
}
