"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HabitIcon } from "@/components/habits/icon";
import type { ISODate } from "@/lib/domain/dates";
import { BRAND_HEX, type DayLog, type Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { CompletionBurst } from "./completion-burst";
import { HabitBody } from "./habit-bodies";
import { MiniRing } from "./mini-ring";

export interface HabitCardProps {
  habit: Habit;
  log: DayLog;
  ratio: number;
  date: ISODate;
  scheduled: boolean;
  index?: number;
}

export function HabitCard(props: HabitCardProps) {
  const { habit, ratio, scheduled, index = 0 } = props;
  const { t } = useI18n();
  const color = BRAND_HEX[habit.color];
  const done = ratio >= 1;

  // Replay the burst only on the transition to "done", never on first render.
  const prev = useRef(done);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (done && !prev.current) {
      setBurst((b) => b + 1);
    }
    prev.current = done;
  }, [done]);

  return (
    <article
      className={cn(
        "card animate-fade-up relative flex flex-col overflow-hidden p-5 transition-[border-color,box-shadow] duration-500",
        done && "border-transparent",
        !scheduled && "opacity-70",
      )}
      style={{
        animationDelay: `${index * 45}ms`,
        boxShadow: done ? `0 0 0 1.5px ${color}55, 0 14px 34px -18px ${color}aa` : undefined,
      }}
    >
      {done && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-[0.09]" style={{ background: `linear-gradient(180deg, ${color}, transparent)` }} />
      )}

      <header className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl" style={{ background: `${color}1f`, color }}>
            <HabitIcon name={habit.icon} size={19} strokeWidth={2.1} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-display text-[15.5px] font-semibold tracking-tight">{habit.name}</h3>
            <p className="truncate text-xs text-muted">{scheduled ? habit.description : t.tracking.restDay}</p>
          </div>
        </div>
        <div className="relative grid h-8 w-8 shrink-0 place-items-center">
          {done ? (
            <span key={burst} className="animate-pop grid h-8 w-8 place-items-center rounded-full text-white" style={{ background: color }}>
              <Check size={17} strokeWidth={3} />
            </span>
          ) : (
            <>
              <MiniRing ratio={ratio} color={color} size={32} />
              <span className="absolute text-[9px] font-semibold tabular-nums text-muted">{Math.round(ratio * 100)}</span>
            </>
          )}
        </div>
      </header>

      <div className="relative mt-4 flex flex-1 flex-col">
        {burst > 0 && <CompletionBurst key={burst} />}
        <HabitBody {...props} />
      </div>
    </article>
  );
}
