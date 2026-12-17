"use client";

import { useI18n } from "@/lib/i18n/client";
import { clamp } from "@/lib/utils";
import { tones } from "./color";

const LINES_PER_PAGE = 8;
const LEFT = "M100 24 C80 14 46 12 14 18 V112 C46 106 80 108 100 118 Z";
const RIGHT = "M100 24 C120 14 154 12 186 18 V112 C154 106 120 108 100 118 Z";

/**
 * An open book whose lines "fill with ink" as today's pages are read.
 * The page stacks underneath show how far into the whole book you are.
 */
export function BookOpen({ ratio, bookRatio, color, className }: { ratio: number; bookRatio: number; color: string; className?: string }) {
  const { t } = useI18n();
  const c = tones(color);
  const total = LINES_PER_PAGE * 2;
  const filled = Math.round(clamp(ratio) * total);
  const leftStack = 1 + Math.round(clamp(bookRatio) * 5);
  const rightStack = 1 + Math.round((1 - clamp(bookRatio)) * 5);

  const line = (i: number) => {
    const page = i < LINES_PER_PAGE ? 0 : 1;
    const row = i % LINES_PER_PAGE;
    const y = 36 + row * 9;
    const indent = row === 0 ? 8 : 0;
    const width = [62, 66, 60, 66, 54, 64, 66, 40][row];
    const x1 = page === 0 ? 24 + indent : 110 + indent;
    return { x1, x2: x1 + width - indent, y, on: i < filled };
  };

  return (
    <svg viewBox="0 0 200 136" className={className} role="img" aria-label={t.habits.visuals.pagesToday(Math.round(ratio * 100))}>
      {/* page stacks (book progress) */}
      {Array.from({ length: leftStack }, (_, i) => (
        <path key={`l${i}`} d={`M100 ${119 + i * 2} C80 ${109 + i * 2} 46 ${107 + i * 2} 14 ${113 + i * 2}`} fill="none" stroke="currentColor" strokeOpacity={0.16} strokeWidth="1.2" />
      ))}
      {Array.from({ length: rightStack }, (_, i) => (
        <path key={`r${i}`} d={`M100 ${119 + i * 2} C120 ${109 + i * 2} 154 ${107 + i * 2} 186 ${113 + i * 2}`} fill="none" stroke="currentColor" strokeOpacity={0.16} strokeWidth="1.2" />
      ))}

      <path d={LEFT} fill="var(--surface)" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={RIGHT} fill="var(--surface)" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M100 24 V118" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1.5" />
      <path d="M100 24 C96 60 96 90 100 118 C104 90 104 60 100 24" fill="currentColor" opacity="0.04" />

      {Array.from({ length: total }, (_, i) => line(i)).map((l, i) => (
        <line
          key={i}
          x1={l.x1}
          x2={l.x2}
          y1={l.y}
          y2={l.y}
          strokeWidth="3.2"
          strokeLinecap="round"
          stroke={l.on ? c.base : "var(--track)"}
          style={{ transition: `stroke 400ms ease ${l.on ? i * 25 : 0}ms` }}
        />
      ))}

      {/* bookmark ribbon at the reading position */}
      <path d="M152 12 V44 L158 38 L164 44 V12 Z" fill={c.dark} />
    </svg>
  );
}
