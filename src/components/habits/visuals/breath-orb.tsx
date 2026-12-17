"use client";

import { useId } from "react";
import { clamp } from "@/lib/utils";

/** Duration habits: a breathing orb inside a progress arc. */
export function BreathOrb({ ratio, size = 140, children }: { ratio: number; size?: number; children?: React.ReactNode }) {
  const id = useId().replace(/:/g, "");
  const r = 60;
  const C = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 140 140" width={size} height={size} aria-hidden>
        <defs>
          <radialGradient id={`${id}-o`} cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="var(--color-violet)" stopOpacity="0.05" />
            <stop offset="55%" stopColor="var(--color-violet)" stopOpacity="0.16" />
            <stop offset="85%" stopColor="var(--color-violet)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-violet)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-a`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-indigo)" />
            <stop offset="100%" stopColor="var(--color-violet)" />
          </linearGradient>
        </defs>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--track)" strokeWidth="7" />
        <circle
          cx="70" cy="70" r={r} fill="none" stroke={`url(#${id}-a)`} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - clamp(ratio))} transform="rotate(-90 70 70)"
          style={{ transition: "stroke-dashoffset 900ms var(--ease-out-soft)" }}
        />
        <circle cx="70" cy="70" r="46" fill={`url(#${id}-o)`} className="animate-breathe" />
        <circle cx="70" cy="70" r="30" fill="var(--color-violet)" opacity="0.08" className="animate-breathe" style={{ animationDelay: "-2.5s" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
