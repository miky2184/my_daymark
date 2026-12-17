"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/lib/client/store";
import { addDays, type ISODate } from "@/lib/domain/dates";
import { summarizeDay } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { MiniRing } from "./mini-ring";

/** Last 14 days as tappable mini rings — consult or correct previous days. */
export function DayStrip() {
  const { today, selected, setSelected, state } = useAppStore();
  const { f } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ left: ref.current.scrollWidth });
  }, []);
  const days: ISODate[] = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  return (
    <div ref={ref} className="scrollbar-none -mx-4 flex snap-x gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {days.map((d) => {
        const s = summarizeDay(state.habits, state.logs, d);
        const active = d === selected;
        const score = s.score ?? 0;
        return (
          <button
            key={d}
            type="button"
            onClick={() => setSelected(d)}
            aria-pressed={active}
            aria-label={`${f.cap(f.date.full(d))}, ${Math.round(score * 100)}%`}
            className={cn(
              "flex min-w-[52px] snap-end flex-col items-center gap-1.5 rounded-2xl px-1.5 py-2.5 transition-all",
              active ? "bg-ink text-white shadow-lg dark:bg-white dark:text-ink" : "text-muted hover:bg-surface-2",
            )}
          >
            <span className="text-[10.5px] font-medium uppercase tracking-wide opacity-80">{f.date.weekdayShort(d).slice(0, 2)}</span>
            <span className="relative grid place-items-center">
              <MiniRing ratio={score} size={34} stroke={3.5} color={active ? "#5b8cff" : "var(--color-royal)"} track={active ? "rgb(127 127 127 / 0.35)" : "var(--track)"} />
              {score >= 1 && <span className={cn("absolute inset-[5px] rounded-full", active ? "bg-white/15 dark:bg-royal/20" : "bg-royal/12")} />}
              <span className="absolute font-display text-[13px] font-semibold tabular-nums">{f.date.dayNum(d)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
