"use client";

import { useId } from "react";
import { useI18n } from "@/lib/i18n/client";
import { clamp } from "@/lib/utils";
import { tones } from "./color";

const FILL_TOP = 50;
const FILL_BOTTOM = 206;
const BOTTLE =
  "M48 20 H72 V32 C72 39 78 43 86 47 C97 53 102 61 102 73 V186 C102 198 94 206 82 206 H38 C26 206 18 198 18 186 V73 C18 61 23 53 34 47 C42 43 48 39 48 32 Z";
const WAVE = (() => {
  let d = "M0 0";
  for (let x = 0; x < 360; x += 30) d += ` q15 ${x % 60 === 0 ? -5 : 5} 30 0`;
  return d + " V240 H0 Z";
})();

/** A bottle that fills as water is logged. Pure SVG + CSS motion. */
export function WaterBottle({ ratio, color, className }: { ratio: number; color: string; className?: string }) {
  const c = tones(color);
  const id = useId().replace(/:/g, "");
  const { t } = useI18n();
  const r = clamp(ratio);
  const y = FILL_BOTTOM - r * (FILL_BOTTOM - FILL_TOP) - (r > 0 ? 3 : -6);

  return (
    <svg viewBox="0 0 120 212" className={className} role="img" aria-label={t.habits.visuals.bottle(Math.round(r * 100))}>
      <defs>
        <clipPath id={`${id}-clip`}>
          <path d={BOTTLE} />
        </clipPath>
        <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c.light} />
          <stop offset="55%" stopColor={c.base} />
          <stop offset="100%" stopColor={c.dark} />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c.base} stopOpacity="0.10" />
          <stop offset="100%" stopColor={c.base} stopOpacity="0.03" />
        </linearGradient>
      </defs>

      {/* cap */}
      <rect x="43" y="3" width="34" height="15" rx="5" fill={c.dark} />
      <rect x="43" y="13" width="34" height="5" fill={c.deep} opacity="0.6" />

      <path d={BOTTLE} fill={`url(#${id}-glass)`} />

      <g clipPath={`url(#${id}-clip)`}>
        <g style={{ transform: `translateY(${y}px)`, transition: "transform 1s var(--ease-out-soft)" }}>
          <g className="animate-wave-slow" opacity="0.45">
            <path d={WAVE} fill={c.base} transform="translate(-20 -3)" />
          </g>
          <g className="animate-wave">
            <path d={WAVE} fill={`url(#${id}-water)`} />
          </g>
        </g>
        {r > 0.04 &&
          [
            { cx: 40, d: "0s", r: 2.2 },
            { cx: 66, d: "1.2s", r: 1.6 },
            { cx: 82, d: "2.3s", r: 2.6 },
            { cx: 54, d: "3s", r: 1.4 },
          ].map((b) => (
            <circle key={b.cx} cx={b.cx} cy={200} r={b.r} fill="white" opacity="0.7" className="animate-bubble" style={{ animationDelay: b.d }} />
          ))}
        {/* graduation ticks */}
        {[0.25, 0.5, 0.75].map((t) => {
          const ty = FILL_BOTTOM - t * (FILL_BOTTOM - FILL_TOP);
          return <line key={t} x1="88" x2="96" y1={ty} y2={ty} stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" strokeLinecap="round" />;
        })}
      </g>

      {/* glass highlight + outline */}
      <rect x="27" y="70" width="6" height="112" rx="3" fill="white" opacity="0.35" />
      <path d={BOTTLE} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2" />
    </svg>
  );
}
