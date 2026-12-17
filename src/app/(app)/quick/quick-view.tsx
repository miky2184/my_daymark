"use client";

import { Check, Minus, Plus, ShieldCheck, ShieldX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { HabitIcon } from "@/components/habits/icon";
import { tones } from "@/components/habits/visuals/color";
import { MiniRing } from "@/components/tracking/mini-ring";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppStore } from "@/lib/client/store";
import { addedAmount } from "@/lib/domain/entries";
import { habitAt, isLive, isScheduled, logFor, summarizeDay } from "@/lib/domain/scoring";
import { BRAND_HEX, type DayLog, type Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

/**
 * One row per habit due today, one tap to log. Opened from the Home Screen shortcut
 * and from reminder notifications (?habit=<id> puts that habit first).
 */
export function QuickView() {
  const { ready, state, today } = useAppStore();
  const { t } = useI18n();
  const focus = useSearchParams().get("habit");
  const focused = useRef<HTMLLIElement>(null);
  useEffect(() => focused.current?.scrollIntoView({ block: "center" }), [ready]);
  if (!ready) return <Skeleton className="h-96 rounded-[22px]" />;

  const summary = summarizeDay(state.habits, state.logs, today);
  const ratioOf = new Map(summary.perHabit.map((p) => [p.habit.id, p.ratio]));
  const due = state.habits
    .filter((h) => h.status === "active" && isLive(h, today) && (habitAt(h, today).type === "frequency" || isScheduled(h, today)))
    .map((h) => habitAt(h, today))
    // Focused habit first, then what is still open, then what is done.
    .sort((a, b) => Number(b.id === focus) - Number(a.id === focus) || Number((ratioOf.get(a.id) ?? 0) >= 1) - Number((ratioOf.get(b.id) ?? 0) >= 1));
  const open = due.filter((h) => (ratioOf.get(h.id) ?? 0) < 1).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="px-1">
        <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.quick.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.quick.subtitle}</p>
      </header>
      {due.length === 0 ? (
        <p className="card p-6 text-sm text-muted">{t.quick.nothing}</p>
      ) : (
        <ul className="space-y-2.5">
          {due.map((h) => (
            <QuickRow key={h.id} ref={h.id === focus ? focused : undefined} habit={h} log={logFor(state.logs, today, h.id)} ratio={ratioOf.get(h.id) ?? 0} highlight={h.id === focus} />
          ))}
        </ul>
      )}
      {due.length > 0 && open === 0 && <p className="px-1 text-sm font-medium text-[#4f7f08] dark:text-lime">{t.quick.allDone}</p>}
      <Link href="/today" className="inline-block px-1 text-sm font-medium text-royal hover:underline">
        {t.quick.openToday}
      </Link>
    </div>
  );
}

function QuickRow({ habit, log, ratio, highlight, ref }: { habit: Habit; log: DayLog; ratio: number; highlight: boolean; ref?: React.Ref<HTMLLIElement> }) {
  const { f } = useI18n();
  const color = BRAND_HEX[habit.color];
  const done = ratio >= 1;
  const progress =
    habit.type === "quantity" || habit.type === "duration" || (habit.type === "counter" && !habit.slots?.length)
      ? `${f.number(log.value)} / ${f.number(habit.target)} ${habit.unit}`.trim()
      : habit.slots?.length
        ? `${log.done.length} / ${habit.slots.length}`
        : null;

  return (
    <li
      ref={ref}
      className={cn("card p-4 transition", highlight && "ring-2", done && "opacity-80")}
      style={highlight ? ({ "--tw-ring-color": color } as React.CSSProperties) : undefined}
    >
      <div className="flex items-center gap-3">
        <span className="relative grid size-11 shrink-0 place-items-center">
          <MiniRing ratio={ratio} color={color} size={44} stroke={4} />
          <HabitIcon name={habit.icon} size={18} className="absolute" style={{ color }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{habit.name}</p>
          {progress && <p className="text-xs tabular-nums text-muted">{progress}</p>}
        </div>
        {done && <Check size={18} className="shrink-0" style={{ color }} aria-hidden />}
      </div>
      <div className="mt-3">
        <Controls habit={habit} log={log} color={color} />
      </div>
    </li>
  );
}

const btn = "inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition active:scale-95";

function Controls({ habit, log, color }: { habit: Habit; log: DayLog; color: string }) {
  const { actions, today } = useAppStore();
  const { t, f } = useI18n();
  const soft = { background: `${color}1f`, color: tones(color).dark };
  // Selected state: the dark tone keeps white text readable on light brand colours (amber, lime).
  const solid = { background: tones(color).deep, color: "#fff" };

  if (habit.type === "avoidance") {
    return (
      <div className="flex gap-2 [&>button]:flex-1">
        <button type="button" className={btn} style={log.state === "kept" ? solid : soft} aria-pressed={log.state === "kept"} onClick={() => actions.setAvoidance(habit.id, log.state === "kept" ? undefined : "kept", today)}>
          <ShieldCheck size={16} /> {t.quick.kept}
        </button>
        <button type="button" className={cn(btn, "border border-line-strong", log.state === "violated" ? "bg-rose text-white" : "text-muted")} aria-pressed={log.state === "violated"} onClick={() => actions.setAvoidance(habit.id, log.state === "violated" ? undefined : "violated", today)}>
          <ShieldX size={16} /> {t.quick.slip}
        </button>
      </div>
    );
  }

  if (habit.slots?.length) {
    return (
      <div className="flex flex-wrap gap-2">
        {habit.slots.map((s) => {
          const on = log.done.includes(s.key);
          return (
            <button key={s.key} type="button" className={btn} style={on ? solid : soft} aria-pressed={on} onClick={() => actions.toggleSlot(habit.id, s.key, today)}>
              {on && <Check size={15} />} {s.label}
            </button>
          );
        })}
      </div>
    );
  }

  if (habit.type === "boolean" || habit.type === "frequency") {
    return (
      <button type="button" className={cn(btn, "w-full")} style={log.value >= 1 ? solid : soft} aria-pressed={log.value >= 1} onClick={() => actions.setCheck(habit.id, !(log.value >= 1), today)}>
        <Check size={16} /> {log.value >= 1 ? t.quick.undo : t.quick.done}
      </button>
    );
  }

  // Sleep is a value for the night, not something that adds up.
  if (habit.visual === "moon_sleep") {
    const picks = habit.quickAdds?.length ? habit.quickAdds : [6, 7, 8];
    return (
      <div className="flex gap-2 [&>button]:flex-1">
        {picks.map((h) => (
          <button key={h} type="button" className={btn} style={log.value === h ? solid : soft} aria-pressed={log.value === h} onClick={() => actions.setValue(habit.id, h, today)}>
            {f.number(h)} {t.tracking.hoursShort}
          </button>
        ))}
      </div>
    );
  }

  const amounts = habit.quickAdds?.length ? habit.quickAdds.slice(0, 3) : [habit.type === "counter" ? 1 : Math.max(1, Math.round(habit.target / 4))];
  // "−" takes back the last amount added (never more than what is logged).
  const last = [...log.events].reverse().find((e) => addedAmount(e) > 0);
  const takeBack = Math.min(log.value, last ? addedAmount(last) : amounts[0]);
  return (
    <div className="flex gap-2">
      {log.value > 0 && (
        <button type="button" aria-label={t.tracking.removeLast} className="grid size-11 shrink-0 place-items-center rounded-full border border-line-strong text-muted active:scale-95" onClick={() => actions.addValue(habit.id, -takeBack, today)}>
          <Minus size={16} />
        </button>
      )}
      <div className="flex flex-1 gap-2 [&>button]:flex-1">
        {amounts.map((a) => (
          <button key={a} type="button" className={btn} style={soft} onClick={() => actions.addValue(habit.id, a, today)}>
            <Plus size={14} strokeWidth={2.8} /> {f.number(a)} <span className="font-medium opacity-80 max-[380px]:hidden">{habit.unit}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
