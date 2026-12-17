"use client";

import { useId } from "react";
import { useI18n } from "@/lib/i18n/client";
import { tones } from "./color";

const SHIELD = "M60 8 L100 22 V58 C100 86 82 104 60 114 C38 104 20 86 20 58 V22 Z";

/** Avoidance habits: a shield that holds the alcohol-free streak. */
export function Shield({ kept, days, color, className }: { kept: boolean; days: number; color: string; className?: string }) {
  const c = tones(color);
  const id = useId().replace(/:/g, "");
  const { t } = useI18n();
  return (
    <svg viewBox="0 0 120 122" className={className} role="img" aria-label={t.habits.visuals.streak(days)}>
      <defs>
        <linearGradient id={`${id}-s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c.base} />
          <stop offset="100%" stopColor={c.dark} />
        </linearGradient>
      </defs>
      <path d={SHIELD} fill={kept ? `url(#${id}-s)` : "var(--surface-2)"} style={{ transition: "fill 400ms ease" }} />
      <path d={SHIELD} fill="none" stroke={kept ? "transparent" : c.base} strokeOpacity="0.45" strokeWidth="2" strokeDasharray="5 5" />
      <path d="M60 16 L92 27 V40 C76 34 60 38 28 50 V27 Z" fill="white" opacity={kept ? 0.12 : 0.4} />
      <text x="60" y="68" textAnchor="middle" className="font-display" fontWeight="700" fontSize="34" fill={kept ? "white" : c.base}>
        {days}
      </text>
      <text x="60" y="86" textAnchor="middle" fontSize="10" fontWeight="600" letterSpacing="1.5" fill={kept ? "white" : "var(--muted)"} opacity="0.85">
        {t.habits.visuals.dayUnit(days)}
      </text>
    </svg>
  );
}
