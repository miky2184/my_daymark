"use client";

import { useId } from "react";
import { useI18n } from "@/lib/i18n/client";
import { tones } from "./color";

/** Avoidance state of the day: kept (stayed away), violated (a slip) or not logged yet. */
export type AbstainState = "kept" | "violated" | undefined;

interface AbstainProps {
  state: AbstainState;
  days: number;
  color: string;
  className?: string;
}

/**
 * Shared frame for "no sweets", "no snacks"…: on a kept day the item fades,
 * gets struck through and a badge shows the streak; on a slip it is drawn in full.
 */
function AbstainFrame({ state, days, color, label, className, children }: AbstainProps & { label: string; children: (muted: boolean) => React.ReactNode }) {
  const c = tones(color);
  const kept = state === "kept";
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={label}>
      <circle cx="60" cy="60" r="54" fill={kept ? c.soft : "var(--surface-2)"} opacity={kept ? 0.45 : 1} style={{ transition: "fill 400ms ease" }} />
      <circle cx="60" cy="60" r="54" fill="none" stroke={c.base} strokeOpacity={state === "violated" ? 0.5 : 0.18} strokeWidth="1.5" strokeDasharray={state ? undefined : "4 5"} />
      <g style={{ opacity: kept ? 0.55 : 1, transition: "opacity 400ms ease" }}>{children(kept)}</g>
      {kept && (
        <g className="animate-pop">
          <path d="M26 94 L94 26" stroke={c.dark} strokeWidth="7" strokeLinecap="round" />
          <path d="M26 94 L94 26" stroke="white" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
          <circle cx="92" cy="92" r="17" fill={c.base} stroke="var(--surface)" strokeWidth="3" />
          <text x="92" y="98" textAnchor="middle" className="font-display" fontSize={days > 99 ? 12 : 16} fontWeight="700" fill="white">
            {days}
          </text>
        </g>
      )}
    </svg>
  );
}

function useLabel(item: string, state: AbstainState, days: number) {
  const { t } = useI18n();
  const v = t.habits.visuals;
  return `${item} · ${state === "kept" ? v.streak(days) : state === "violated" ? v.slipToday : v.notLoggedYet}`;
}

/** A wrapped sweet with twisted ends. */
export function Candy(props: AbstainProps) {
  const id = useId().replace(/:/g, "");
  const { t } = useI18n();
  const c = tones(props.color);
  const label = useLabel(t.habits.visuals.sweetItem, props.state, props.days);
  return (
    <AbstainFrame {...props} label={label}>
      {() => (
        <g transform="rotate(-18 60 60)">
          <defs>
            <linearGradient id={`${id}-w`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.light} />
              <stop offset="100%" stopColor={c.base} />
            </linearGradient>
            <clipPath id={`${id}-b`}>
              <ellipse cx="60" cy="60" rx="22" ry="17" />
            </clipPath>
          </defs>
          {/* twisted wrapper ends */}
          <path d="M40 60 L18 44 C15 50 15 54 20 60 C15 66 15 70 18 76 Z" fill={`url(#${id}-w)`} />
          <path d="M80 60 L102 44 C105 50 105 54 100 60 C105 66 105 70 102 76 Z" fill={`url(#${id}-w)`} />
          <path d="M22 50 L36 58 M22 70 L36 62 M98 50 L84 58 M98 70 L84 62" stroke="white" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
          {/* sweet with candy stripes */}
          <ellipse cx="60" cy="60" rx="22" ry="17" fill={c.base} />
          <g clipPath={`url(#${id}-b)`}>
            {[-20, -6, 8, 22].map((x) => (
              <path key={x} d={`M${60 + x} 38 L${60 + x + 12} 38 L${60 + x - 6} 82 L${60 + x - 18} 82 Z`} fill="white" opacity="0.32" />
            ))}
          </g>
          <ellipse cx="53" cy="52" rx="7" ry="3.5" fill="white" opacity="0.5" />
          <ellipse cx="60" cy="60" rx="22" ry="17" fill="none" stroke={c.dark} strokeOpacity="0.35" strokeWidth="1.2" />
        </g>
      )}
    </AbstainFrame>
  );
}

/** A crimped bag of crisps with a window showing the chips. */
export function ChipsBag(props: AbstainProps) {
  const id = useId().replace(/:/g, "");
  const { t } = useI18n();
  const c = tones(props.color);
  const label = useLabel(t.habits.visuals.snackItem, props.state, props.days);
  const BAG = "M36 28 L84 28 C86 46 88 74 86 94 L34 94 C32 74 34 46 36 28 Z";
  return (
    <AbstainFrame {...props} label={label}>
      {() => (
        <g transform="rotate(8 60 60)">
          <defs>
            <linearGradient id={`${id}-bag`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={c.dark} />
              <stop offset="45%" stopColor={c.base} />
              <stop offset="100%" stopColor={c.dark} />
            </linearGradient>
          </defs>
          <path d={BAG} fill={`url(#${id}-bag)`} />
          {/* crimped seals */}
          <path d="M34 28 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 Z" fill={c.dark} />
          <path d="M32 94 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 Z" fill={c.dark} />
          {/* label band */}
          <path d="M35 40 C50 37 70 37 85 40 L85.6 48 C70 45 50 45 34.6 48 Z" fill="white" opacity="0.85" />
          <path d="M44 43.5 H76" stroke={c.dark} strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
          {/* window with chips */}
          <ellipse cx="60" cy="70" rx="17" ry="14" fill="#fff8e6" />
          <g>
            <path d="M48 72 C50 62 60 60 64 66 C60 72 54 76 48 72 Z" fill="#f6b73c" />
            <path d="M58 76 C60 66 70 64 73 70 C70 77 64 80 58 76 Z" fill="#f2a12a" />
            <path d="M52 64 C56 58 64 58 66 62 C62 66 56 67 52 64 Z" fill="#ffcd5a" />
            <circle cx="55" cy="70" r="0.9" fill="#c97a12" />
            <circle cx="66" cy="72" r="0.9" fill="#c97a12" />
            <circle cx="60" cy="62" r="0.8" fill="#c97a12" />
          </g>
          <ellipse cx="60" cy="70" rx="17" ry="14" fill="none" stroke="white" strokeOpacity="0.9" strokeWidth="2" />
          <path d="M40 34 C39 52 39 72 40 88" stroke="white" strokeOpacity="0.25" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </AbstainFrame>
  );
}
