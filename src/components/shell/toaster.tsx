"use client";

import { Undo2, X } from "lucide-react";
import { useAppStore } from "@/lib/client/store";
import { useI18n } from "@/lib/i18n/client";

export function Toaster() {
  const { toast, dismissToast } = useAppStore();
  const { t } = useI18n();
  if (!toast) return null;
  return (
    <div
      key={toast.id}
      role="status"
      className="animate-toast fixed bottom-[calc(env(safe-area-inset-bottom)+84px)] left-1/2 z-50 flex max-w-[92vw] items-center gap-3 rounded-full bg-ink px-4 py-2.5 text-sm text-white shadow-2xl dark:bg-surface-3 lg:bottom-8"
    >
      <span className="truncate">{toast.message}</span>
      {toast.undo && (
        <button
          onClick={() => {
            toast.undo?.();
            dismissToast();
          }}
          className="flex items-center gap-1 font-semibold text-[#8fb1ff] hover:text-white"
        >
          <Undo2 size={14} /> {t.common.undo}
        </button>
      )}
      <button onClick={dismissToast} aria-label={t.shell.dismiss} className="text-white/50 hover:text-white">
        <X size={14} />
      </button>
    </div>
  );
}
