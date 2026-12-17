"use client";

import { X } from "lucide-react";
import { ACHIEVEMENTS } from "@/lib/domain/achievements";
import { useAppStore } from "@/lib/client/store";
import { useI18n } from "@/lib/i18n/client";
import { AchievementIcon, achievementText } from "./badge";

/** Gentle unlock notice, separate from the undo toast so it never hides an Undo. */
export function Celebration() {
  const { celebration, dismissCelebration } = useAppStore();
  const { t } = useI18n();
  if (!celebration) return null;
  const def = ACHIEVEMENTS.find((a) => a.key === celebration.key);
  if (!def) return null;
  const color = `var(--color-${def.color})`;
  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-50 flex justify-center px-4">
      <div key={celebration.key} className="animate-pop card flex items-center gap-3 py-2.5 pl-2.5 pr-3 shadow-xl">
        <span className="grid h-10 w-10 place-items-center rounded-full text-white" style={{ background: color }}>
          <AchievementIcon name={def.icon} />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.achievements.celebration}</p>
          <p className="font-display text-sm font-semibold">
            {achievementText(def.key, t).name}
            {celebration.more > 0 && <span className="font-sans text-xs font-normal text-muted">{t.achievements.andMore(celebration.more)}</span>}
          </p>
        </div>
        <button onClick={dismissCelebration} aria-label={t.achievements.dismiss} className="ml-1 text-subtle hover:text-text">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
