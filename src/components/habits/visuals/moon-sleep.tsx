"use client";

import { useId } from "react";
import { useI18n } from "@/lib/i18n/client";
import { clamp } from "@/lib/utils";
import { tones } from "./color";

/** Stars of the night sky, lit one by one as the sleep target gets closer. */
const STARS = [
  { x: 30, y: 38, r: 2.4 },
  { x: 46, y: 22, r: 1.6 },
  { x: 108, y: 30, r: 2 },
  { x: 118, y: 62, r: 1.5 },
  { x: 24, y: 84, r: 1.7 },
  { x: 40, y: 108, r: 2.2 },
  { x: 112, y: 104, r: 1.8 },
];

const SPARK = (x: number, y: number, r: number) =>
  `M${x} ${y - r * 2.2} L${x + r * 0.55} ${y - r * 0.55} L${x + r * 2.2} ${y} L${x + r * 0.55} ${y + r * 0.55} L${x} ${y + r * 2.2} L${x - r * 0.55} ${y + r * 0.55} L${x - r * 2.2} ${y} L${x - r * 0.55} ${y - r * 0.55} Z`;

/**
 * Sleep: a night sky tinted with the habit colour. The moon waxes from a thin
 * crescent to full as the hours approach the target, and the stars come out.
 */
export function MoonSleep({ ratio, color, className }: { ratio: number; color: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const { t } = useI18n();
  const c = tones(color);
  const r = clamp(ratio);
  const lit = Math.round(r * STARS.length);
  // The shadow disc slides off the moon: covered at 0, fully off at 1.
  const shadowX = 70 + 8 + r * 52;

  return (
    <svg viewBox="0 0 140 140" className={className} role="img" aria-label={t.habits.visuals.moonSleep(Math.round(r * 100))}>
      <defs>
        <radialGradient id={`${id}-sky`} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor={c.dark} />
          <stop offset="100%" stopColor={c.deep} />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0%" stopColor="#fff6d6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fff6d6" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-sky-clip`}>
          <rect x="4" y="4" width="132" height="132" rx="34" />
        </clipPath>
        <clipPath id={`${id}-moon`}>
          <circle cx="70" cy="68" r="27" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${id}-sky-clip)`}>
        <rect x="4" y="4" width="132" height="132" fill={`url(#${id}-sky)`} />
        {/* distant hills */}
        <path d="M4 118 C30 104 52 110 72 116 C94 122 116 108 136 112 V136 H4 Z" fill={c.deep} opacity="0.55" />

        {STARS.map((s, i) => (
          <path
            key={i}
            d={SPARK(s.x, s.y, s.r)}
            fill="white"
            opacity={i < lit ? 0.95 : 0.16}
            className={i < lit ? "animate-twinkle" : undefined}
            style={{ transition: "opacity 500ms ease", animationDelay: `${i * 0.7}s` }}
          />
        ))}

        <circle cx="70" cy="68" r={34 + r * 12} fill={`url(#${id}-glow)`} opacity={0.25 + r * 0.75} style={{ transition: "all 900ms var(--ease-out-soft)" }} />
        <circle cx="70" cy="68" r="27" fill="#fff3c4" />
        <g clipPath={`url(#${id}-moon)`}>
          {/* craters */}
          <circle cx="62" cy="60" r="5" fill="#f3dfa0" opacity="0.7" />
          <circle cx="78" cy="78" r="3.6" fill="#f3dfa0" opacity="0.7" />
          <circle cx="80" cy="58" r="2.4" fill="#f3dfa0" opacity="0.7" />
          {/* night shadow: slides away as the hours add up */}
          <circle cx={shadowX} cy="64" r="29" fill={c.dark} style={{ transition: "cx 900ms var(--ease-out-soft)" }} />
        </g>
      </g>
      <rect x="4" y="4" width="132" height="132" rx="34" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1.5" />
    </svg>
  );
}
