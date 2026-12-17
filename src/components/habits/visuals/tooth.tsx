"use client";

import { useId } from "react";
import { useI18n } from "@/lib/i18n/client";
import { clamp } from "@/lib/utils";
import { tones } from "./color";

const TOOTH =
  "M20 8 C12 8 8 15 8 23 C8 33 13 38 15 48 C16 54 18 58 21 58 C25 58 25 50 27 44 C28 40 30 38 32 38 C34 38 36 40 37 44 C39 50 39 58 43 58 C46 58 48 54 49 48 C51 38 56 33 56 23 C56 15 52 8 44 8 C39 8 36 11 32 11 C28 11 25 8 20 8 Z";

/** A tooth that fills from the bottom with each brushing; sparkles when done. */
export function Tooth({ ratio, color, className }: { ratio: number; color: string; className?: string }) {
  const c = tones(color);
  const id = useId().replace(/:/g, "");
  const { t } = useI18n();
  const r = clamp(ratio);
  const y = 60 - r * 54;
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={t.habits.visuals.brushed(Math.round(r * 100))}>
      <defs>
        <clipPath id={`${id}-c`}>
          <path d={TOOTH} />
        </clipPath>
        <linearGradient id={`${id}-g`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={c.base} />
          <stop offset="100%" stopColor={c.light} />
        </linearGradient>
      </defs>
      <path d={TOOTH} fill="var(--surface-2)" />
      <g clipPath={`url(#${id}-c)`}>
        <rect x="0" width="64" height="64" fill={`url(#${id}-g)`} style={{ transform: `translateY(${y}px)`, transition: "transform 700ms var(--ease-spring)" }} />
      </g>
      <path d={TOOTH} fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.6" />
      <path d="M17 17 C15 20 15 24 16 27" stroke="white" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      {r >= 1 && (
        <g className="animate-pop" fill="var(--color-amber)">
          <path d="M55 6 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z" />
          <path d="M7 44 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1z" />
        </g>
      )}
    </svg>
  );
}
