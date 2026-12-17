"use client";

import { Check, Download, Share } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { usePwa } from "./pwa-provider";

export function InstallCard() {
  const { standalone, ios, canInstall, install, supported } = usePwa();
  const { t } = useI18n();
  const m = t.pwa.install;
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-surface-2/70 p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-royal/10 text-royal">{standalone ? <Check size={16} /> : <Download size={16} />}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{standalone ? m.installedTitle : m.title}</p>
        <p className="mt-0.5 text-xs text-muted">
          {standalone
            ? m.installedBody
            : ios
              ? <>{m.iosTap} <Share size={11} className="inline align-[-1px]" /> {m.iosShare}{m.iosThen}</>
              : canInstall
                ? m.promptBody
                : supported
                  ? m.menuBody
                  : m.unsupported}
        </p>
      </div>
      {canInstall && !standalone && (
        <button onClick={() => void install()} className="h-9 shrink-0 rounded-full bg-royal px-4 text-sm font-semibold text-white">
          {m.button}
        </button>
      )}
    </div>
  );
}
