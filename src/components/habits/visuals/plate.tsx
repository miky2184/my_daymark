"use client";

import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

/** A plate that gets "served" when today's eating goal is kept. */
export function Plate({ done, color, className }: { done: boolean; color: string; className?: string }) {
  const { t } = useI18n();
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={done ? t.habits.visuals.plateDone : t.habits.visuals.plateNotYet}>
      <circle cx="60" cy="62" r="50" fill="var(--surface-2)" />
      <circle cx="60" cy="62" r="50" fill="none" stroke={done ? color : "currentColor"} strokeOpacity={done ? 0.55 : 0.12} strokeWidth={done ? 2.5 : 1.5} style={{ transition: "stroke 400ms ease" }} />
      <circle cx="60" cy="62" r="36" fill="var(--surface)" stroke="currentColor" strokeOpacity={done ? 0.08 : 0.18} strokeWidth="1.5" strokeDasharray={done ? undefined : "4 5"} />
      <g className={cn("origin-center transition-all duration-500", done ? "scale-100 opacity-100" : "scale-75 opacity-0")} style={{ transformBox: "fill-box" }}>
        {/* leaf */}
        <path d="M44 70 C40 54 52 42 70 44 C72 60 60 72 44 70 Z" fill="var(--color-lime)" />
        <path d="M46 68 C54 60 60 54 68 47" stroke="#5e9a07" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        {/* tomato + grains */}
        <circle cx="74" cy="72" r="8" fill="var(--color-rose)" />
        <path d="M71 65 l3 2 3 -2" stroke="#3d8a1f" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <circle cx="58" cy="82" r="3.2" fill="var(--color-amber)" />
        <circle cx="64" cy="85" r="2.6" fill="var(--color-amber)" />
        <circle cx="52" cy="79" r="2.4" fill="var(--color-ember)" />
      </g>
    </svg>
  );
}
