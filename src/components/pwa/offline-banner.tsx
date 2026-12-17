"use client";

import { CloudOff } from "lucide-react";
import { useOffline } from "next/offline";
import { useAppStore } from "@/lib/client/store";
import { useI18n } from "@/lib/i18n/client";

/** Shown in the app shell while the network is gone. Tracking keeps working. */
export function OfflineBanner() {
  const framework = useOffline();
  const { sync } = useAppStore();
  const { t } = useI18n();
  if (!framework && sync.status !== "offline") return null;
  return (
    <div role="status" className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-2.5 text-sm">
      <CloudOff size={16} className="shrink-0 text-[#b07d00] dark:text-amber" />
      <span>
        <strong className="font-semibold">{t.pwa.offline.bannerTitle}</strong>{" "}
        <span className="text-muted">{t.pwa.offline.bannerBody(sync.pending)}</span>
      </span>
    </div>
  );
}
