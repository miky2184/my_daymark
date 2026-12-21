"use client";

import { Check, Footprints, Minus, Moon, Plus, Sun, Sunrise } from "lucide-react";
import { Candy, ChipsBag } from "@/components/habits/visuals/abstain";
import { BookOpen } from "@/components/habits/visuals/book-open";
import { BreathOrb } from "@/components/habits/visuals/breath-orb";
import { tones } from "@/components/habits/visuals/color";
import { MoonSleep } from "@/components/habits/visuals/moon-sleep";
import { Plate } from "@/components/habits/visuals/plate";
import { Shield } from "@/components/habits/visuals/shield";
import { TickRing } from "@/components/habits/visuals/tick-ring";
import { Tooth } from "@/components/habits/visuals/tooth";
import { WaterBottle } from "@/components/habits/visuals/water-bottle";
import { useAppStore, WEARABLE_NAMES } from "@/lib/client/store";
import { addDays, startOfWeek } from "@/lib/domain/dates";
import { addedAmount } from "@/lib/domain/entries";
import { habitStreak, logFor, periodCount } from "@/lib/domain/scoring";
import { BRAND_HEX } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import type { HabitCardProps } from "./habit-card";

export function HabitBody(props: HabitCardProps) {
  switch (props.habit.visual) {
    case "water_bottle":
      return <WaterBody {...props} />;
    case "book":
      return <ReadingBody {...props} />;
    case "steps_ring":
      return <StepsBody {...props} />;
    case "tooth_slots":
      return <TeethBody {...props} />;
    case "skin_ritual":
      return <SkinBody {...props} />;
    case "plate":
      return <PlateBody {...props} />;
    case "shield_streak":
    case "no_sweets":
    case "no_snacks":
      return <AbstainBody {...props} />;
    case "moon_sleep":
      return <SleepBody {...props} />;
    case "breath_orb":
      return <BreathBody {...props} />;
    case "week_dots":
      return <WeekBody {...props} />;
    default:
      return <GenericBody {...props} />;
  }
}

/** Fallback visual for any type: a dial in the habit colour + type-appropriate controls. */
function GenericBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const { t } = useI18n();
  const color = BRAND_HEX[habit.color];
  const done = ratio >= 1;
  return (
    <div className="flex flex-1 items-center gap-5">
      <TickRing ratio={ratio} stops={[color, color]} size={120} ticks={36} className="shrink-0">
        <p className="font-display text-xl font-semibold tabular-nums">{Math.round(ratio * 100)}%</p>
      </TickRing>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {habit.type === "boolean" ? (
          <button
            type="button"
            aria-pressed={done}
            onClick={() => actions.setCheck(habit.id, !done, date)}
            className="flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition active:scale-[0.97]"
            style={done ? { background: color, color: "white" } : { background: `${color}18`, color }}
          >
            <Check size={16} strokeWidth={3} /> {done ? t.tracking.done : t.tracking.markDone}
          </button>
        ) : habit.slots?.length ? (
          <div className="flex flex-wrap gap-2">
            {habit.slots.map((s) => {
              const on = log.done.includes(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => actions.toggleSlot(habit.id, s.key, date)}
                  className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition active:scale-95"
                  style={on ? { background: color, color: "white" } : { background: `${color}18`, color }}
                >
                  {on && <Check size={13} strokeWidth={3} />} {s.label}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <Metric value={log.value} target={habit.target} unit={habit.unit} ratio={ratio} />
            <QuickButtons
              amounts={habit.quickAdds?.length ? habit.quickAdds : [1]}
              unit={habit.unit}
              color={color}
              onAdd={(n) => actions.addValue(habit.id, n, date)}
              onUndo={log.value > 0 ? () => actions.addValue(habit.id, -(habit.quickAdds?.[0] ?? 1), date) : undefined}
            />
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */

function Metric({ value, target, unit, ratio }: { value: number; target: number; unit: string; ratio: number }) {
  const { t, f } = useI18n();
  return (
    <div>
      <p className="font-display text-[28px] font-semibold leading-none tracking-tight tabular-nums">
        {f.number(value)}
        <span className="ml-1 text-sm font-medium text-subtle">/ {f.number(target)} {unit}</span>
      </p>
      <p className="mt-1.5 text-xs text-muted">
        {ratio >= 1 ? t.tracking.goalReached : t.tracking.toGo(f.number(Math.max(0, target - value)), unit)}
      </p>
    </div>
  );
}

function QuickButtons({ amounts, unit, onAdd, color, onUndo, fill }: { amounts: number[]; unit: string; onAdd: (n: number) => void; color: string; onUndo?: () => void; fill?: boolean }) {
  const { t, f } = useI18n();
  return (
    <div className={cn("flex gap-2", fill ? "[&>button]:flex-1 [&>button]:justify-center" : "flex-wrap")}>
      {onUndo && (
        <button
          type="button"
          onClick={onUndo}
          aria-label={t.tracking.removeLast}
          className="grid h-10 w-10 flex-none! place-items-center rounded-full border border-line-strong text-muted transition active:scale-95 hover:text-text"
        >
          <Minus size={15} />
        </button>
      )}
      {amounts.map((a) => (
        <button
          key={a}
          type="button"
          onClick={() => onAdd(a)}
          className="flex h-10 min-w-0 items-center gap-1 rounded-full px-3 text-[13px] font-semibold tabular-nums transition active:scale-95"
          style={{ background: `${color}18`, color }}
        >
          <Plus size={13} strokeWidth={2.8} />
          {f.number(a)}
          <span className="font-medium opacity-70 max-[420px]:hidden">{unit}</span>
        </button>
      ))}
    </div>
  );
}

function WaterBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const color = BRAND_HEX[habit.color];
  const { t } = useI18n();
  const last = [...log.events].reverse().find((e) => addedAmount(e) > 0);
  const lastAmount = last ? addedAmount(last) : 0;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 items-center gap-5">
        <WaterBottle ratio={ratio} color={color} className="h-36 w-auto shrink-0 text-text sm:h-40" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Metric value={log.value} target={habit.target} unit={habit.unit} ratio={ratio} />
          <div className="h-1.5 overflow-hidden rounded-full bg-track">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, ratio * 100)}%`, background: `linear-gradient(90deg, ${color}, ${tones(color).dark})` }} />
          </div>
          <p className="text-xs text-muted">{Math.round(ratio * 100)}% · {t.tracking.entriesToday(log.events.length)}</p>
        </div>
      </div>
      <QuickButtons
        fill
        amounts={habit.quickAdds ?? []}
        unit={habit.unit}
        color={color}
        onAdd={(n) => actions.addValue(habit.id, n, date)}
        onUndo={lastAmount ? () => actions.addValue(habit.id, -lastAmount, date) : undefined}
      />
    </div>
  );
}

function ReadingBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions, bookFor } = useAppStore();
  const { t, f } = useI18n();
  const book = bookFor(habit);
  const color = BRAND_HEX[habit.color];
  const bookRatio = book?.totalPages ? book.currentPage / book.totalPages : 0;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center gap-4">
        <BookOpen ratio={ratio} bookRatio={bookRatio} color={color} className="h-28 w-auto shrink-0 text-text" />
        <Metric value={log.value} target={habit.target} unit={habit.unit} ratio={ratio} />
      </div>
      {book && (
        <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-2.5">
          <MiniCover title={book.title} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{book.title}</p>
            <p className="truncate text-[11px] text-muted">
              {book.author} · {t.tracking.bookPage(f.int(book.currentPage), f.int(book.totalPages))}
            </p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-track">
              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${bookRatio * 100}%`, background: color }} />
            </div>
          </div>
          <span className="text-xs font-semibold tabular-nums" style={{ color }}>
            {Math.round(bookRatio * 100)}%
          </span>
        </div>
      )}
      <QuickButtons fill amounts={habit.quickAdds ?? []} unit={t.tracking.pages} color={color} onAdd={(n) => actions.addValue(habit.id, n, date)} />
    </div>
  );
}

/** Generated cover — real covers come from Open Library in Phase 5. */
export function MiniCover({ title, className }: { title: string; className?: string }) {
  return (
    <div className={cn("relative grid h-12 w-9 shrink-0 place-items-center overflow-hidden rounded-[5px] shadow-md", className)} style={{ background: "linear-gradient(160deg, #FEB702, #FF7F2D)" }}>
      <span className="absolute inset-y-0 left-0 w-1 bg-black/15" />
      <span className="px-1 text-center font-display text-[6.5px] font-bold uppercase leading-tight text-white">{title}</span>
    </div>
  );
}

function StepsBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions, state } = useAppStore();
  const { t, f } = useI18n();
  const color = BRAND_HEX[habit.color];
  return (
    <div className="flex flex-1 items-center gap-5">
      <TickRing ratio={ratio} stops={[tones(color).light, color, tones(color).dark]} size={136} className="shrink-0">
        <div>
          <Footprints size={18} className="mx-auto mb-1" style={{ color }} />
          <p className="font-display text-2xl font-semibold leading-none tabular-nums">{f.number(log.value)}</p>
          <p className="mt-1 text-[11px] text-muted">{t.tracking.of(f.number(habit.target))}</p>
        </div>
      </TickRing>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <p className="font-display text-[28px] font-semibold leading-none tabular-nums">{Math.round(ratio * 100)}%</p>
          <p className="mt-1.5 text-xs text-muted">{t.tracking.kmWalked(f.number(log.value * 0.00075, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</p>
        </div>
        <QuickButtons amounts={habit.quickAdds ?? []} unit="" color={color} onAdd={(n) => actions.addValue(habit.id, n, date)} />
        <p className="text-[11px] text-subtle">{state.wearables.length ? t.tracking.wearableSource(t.tracking.wearList(state.wearables.map((w) => WEARABLE_NAMES[w])), state.wearables.length > 1) : t.tracking.healthConnectLater}</p>
      </div>
    </div>
  );
}

const SLOT_ICONS = { morning: Sunrise, afternoon: Sun, evening: Moon } as const;

function TeethBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const color = BRAND_HEX[habit.color];
  return (
    <div className="flex flex-1 items-center gap-5">
      <Tooth ratio={ratio} color={color} className="h-24 w-24 shrink-0 text-text" />
      <div className="grid flex-1 grid-cols-3 gap-2">
        {habit.slots?.map((s) => {
          const on = log.done.includes(s.key);
          const Icon = SLOT_ICONS[s.key as keyof typeof SLOT_ICONS] ?? Sun;
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={on}
              onClick={() => actions.toggleSlot(habit.id, s.key, date)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-2xl border py-3 text-[11px] font-medium transition-all duration-300 active:scale-95",
                on ? "border-transparent text-white" : "border-line-strong text-muted hover:text-text",
              )}
              style={on ? { background: `linear-gradient(160deg, ${color}, #ff6f93)`, boxShadow: `0 8px 18px -10px ${color}` } : undefined}
            >
              {on ? <Check size={18} strokeWidth={3} className="animate-pop" /> : <Icon size={18} />}
              {s.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SkinBody({ habit, log, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const { t } = useI18n();
  const color = BRAND_HEX[habit.color];
  // Groups are habit data (template defaults, or the user's own): the default two get a
  // translated heading, anything else is shown as typed.
  const groups = [...new Set((habit.slots ?? []).map((s) => s.group).filter((g): g is string => !!g))];
  const heading = (g: string) => (g === "Morning" ? t.tracking.morningRitual : g === "Evening" ? t.tracking.eveningRitual : g);
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      {groups.map((g, gi) => {
        const steps = habit.slots?.filter((s) => s.group === g) ?? [];
        const doneCount = steps.filter((s) => log.done.includes(s.key)).length;
        const Icon = gi === 0 ? Sunrise : Moon;
        return (
          <div key={g}>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-muted">
                <Icon size={14} /> {heading(g)}
              </span>
              <span className="tabular-nums text-subtle">
                {doneCount}/{steps.length}
              </span>
            </div>
            <div className="relative flex items-start justify-between px-3">
              <span className="absolute left-7 right-7 top-[17px] h-[3px] rounded-full bg-track" />
              <span
                className="absolute left-7 top-[17px] h-[3px] rounded-full transition-all duration-500"
                style={{ width: `calc((100% - 3.5rem) * ${Math.max(0, doneCount - 1) / Math.max(1, steps.length - 1)})`, background: color }}
              />
              {steps.map((s) => {
                const on = log.done.includes(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => actions.toggleSlot(habit.id, s.key, date)}
                    className="relative z-10 flex w-16 flex-col items-center gap-1.5 text-[11px] font-medium text-muted"
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 place-items-center rounded-full border-2 bg-surface transition-all duration-300 active:scale-90",
                        on ? "border-transparent text-white" : "border-line-strong",
                      )}
                      style={on ? { background: color, boxShadow: `0 6px 14px -6px ${color}` } : undefined}
                    >
                      {on ? <Check size={16} strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-line-strong" />}
                    </span>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PlateBody({ habit, log, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const { t } = useI18n();
  const color = BRAND_HEX[habit.color];
  const done = log.value >= 1;
  return (
    <div className="flex flex-1 items-center gap-5">
      <Plate done={done} color={color} className="h-28 w-28 shrink-0 text-text" />
      <div className="flex flex-1 flex-col gap-3">
        <p className="text-sm text-muted">{done ? t.tracking.plateDone : t.tracking.plateAsk}</p>
        <button
          type="button"
          onClick={() => actions.setCheck(habit.id, !done, date)}
          aria-pressed={done}
          className={cn(
            "flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all active:scale-[0.97]",
            done ? "text-white" : "border-2 border-dashed",
          )}
          style={done ? { background: color, boxShadow: `0 10px 20px -10px ${color}` } : { borderColor: `${color}80`, color }}
        >
          <Check size={16} strokeWidth={3} />
          {done ? t.tracking.onTrack : t.tracking.markOnTrack}
        </button>
      </div>
    </div>
  );
}

function AbstainBody({ habit, log, date }: HabitCardProps) {
  const { actions, state, today } = useAppStore();
  const { t, f } = useI18n();
  const streak = habitStreak(habit, state.logs, today);
  const kept = log.state === "kept";
  const violated = log.state === "violated";
  const color = BRAND_HEX[habit.color];
  const visual = { state: log.state, days: streak.current, color, className: "h-28 w-auto shrink-0" };
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(date, i - 13));
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center gap-4">
        {habit.visual === "no_sweets" ? (
          <Candy {...visual} />
        ) : habit.visual === "no_snacks" ? (
          <ChipsBag {...visual} />
        ) : (
          <Shield kept={kept} days={streak.current} color={color} className={visual.className} />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {violated ? t.tracking.shieldViolated : kept ? (habit.visual === "shield_streak" ? t.tracking.shieldKept : t.tracking.abstainKept) : t.tracking.shieldAsk}
          </p>
          <p className="mt-1 text-xs text-muted">{t.tracking.bestStreak(t.common.days(streak.best))}</p>
          <div className="mt-3 flex gap-[3px]" aria-label={t.tracking.last14}>
            {last14.map((d) => {
              const st = logFor(state.logs, d, habit.id).state;
              return (
                <span
                  key={d}
                  title={`${f.date.dayMonthShort(d)}: ${st === "kept" ? t.tracking.stateKept : st === "violated" ? t.tracking.stateViolated : t.tracking.stateNone}`}
                  className="h-4 flex-1 rounded-[4px]"
                  style={{ background: st === "kept" ? color : st === "violated" ? "var(--color-rose)" : "var(--track)", opacity: st === "kept" ? 0.85 : 1 }}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => actions.setAvoidance(habit.id, kept ? undefined : "kept", date)}
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition active:scale-[0.97]"
          style={kept ? { background: color, color: "white", boxShadow: `0 10px 20px -12px ${color}` } : { background: `${color}1a`, color: tones(color).dark }}
        >
          <Check size={15} strokeWidth={3} /> {kept ? t.tracking.kept : t.tracking.iKeptIt}
        </button>
        <button
          type="button"
          onClick={() => actions.setAvoidance(habit.id, violated ? undefined : "violated", date)}
          className={cn("h-10 rounded-full px-4 text-sm font-medium transition active:scale-[0.97]", violated ? "bg-rose/15 text-rose" : "text-muted hover:bg-surface-2")}
        >
          {violated ? t.tracking.slipLogged : t.tracking.logSlip}
        </button>
      </div>
    </div>
  );
}

/** Sleep: set last night's hours (quick picks or half-hour steps); the moon waxes towards the goal. */
function SleepBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const { t, f } = useI18n();
  const color = BRAND_HEX[habit.color];
  const hours = log.value;
  const picks = habit.quickAdds?.length ? habit.quickAdds : [6, 7, 7.5, 8];
  const step = (delta: number) => actions.setValue(habit.id, Math.max(0, Math.min(24, hours + delta)), date);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 items-center gap-5">
        <MoonSleep ratio={ratio} color={color} className="h-32 w-32 shrink-0 text-text" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-subtle">{t.tracking.lastNight}</p>
          <p className="mt-1 font-display text-[28px] font-semibold leading-none tracking-tight tabular-nums">
            {f.number(hours)}
            <span className="ml-1 text-sm font-medium text-subtle">
              / {f.number(habit.target)} {habit.unit}
            </span>
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {hours === 0 ? t.tracking.sleepAsk : ratio >= 1 ? t.tracking.sleepDone : t.tracking.sleepShort(f.number(habit.target - hours))}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => step(-0.5)}
              disabled={hours <= 0}
              aria-label={t.tracking.halfHourLess}
              className="grid h-9 w-9 place-items-center rounded-full border border-line-strong text-muted transition active:scale-95 hover:text-text disabled:opacity-40"
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              onClick={() => step(0.5)}
              disabled={hours >= 24}
              aria-label={t.tracking.halfHourMore}
              className="grid h-9 w-9 place-items-center rounded-full border border-line-strong text-muted transition active:scale-95 hover:text-text disabled:opacity-40"
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
      </div>
      <div className="flex gap-2 [&>button]:flex-1">
        {picks.map((h) => {
          const on = hours === h;
          return (
            <button
              key={h}
              type="button"
              aria-pressed={on}
              onClick={() => actions.setValue(habit.id, h, date)}
              className="h-10 rounded-full text-sm font-semibold tabular-nums transition active:scale-[0.97]"
              style={on ? { background: color, color: "white", boxShadow: `0 10px 20px -12px ${color}` } : { background: `${color}14`, color: tones(color).dark }}
            >
              {f.number(h)} {t.tracking.hoursShort}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BreathBody({ habit, log, ratio, date }: HabitCardProps) {
  const { actions } = useAppStore();
  const { t, f } = useI18n();
  const color = BRAND_HEX[habit.color];
  return (
    <div className="flex flex-1 items-center gap-5">
      <BreathOrb ratio={ratio} color={color} size={132}>
        <div>
          <p className="font-display text-[26px] font-semibold leading-none tabular-nums">{f.number(log.value)}</p>
          <p className="mt-1 text-[11px] text-muted">{t.tracking.minOf(f.number(habit.target))}</p>
        </div>
      </BreathOrb>
      <div className="flex flex-1 flex-col gap-3">
        <p className="text-sm text-muted">{ratio >= 1 ? t.tracking.breathDone : t.tracking.breathAsk}</p>
        <QuickButtons amounts={habit.quickAdds ?? []} unit={t.tracking.min} color={color} onAdd={(n) => actions.addValue(habit.id, n, date)} />
      </div>
    </div>
  );
}

function WeekBody({ habit, log, date }: HabitCardProps) {
  const { actions, state, today } = useAppStore();
  const { t, f } = useI18n();
  const color = BRAND_HEX[habit.color];
  const mon = startOfWeek(date);
  const count = periodCount(habit, state.logs, date);
  const done = log.value >= 1;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-display text-[28px] font-semibold leading-none tabular-nums">
            {count}
            <span className="ml-1 text-sm font-medium text-subtle">{t.tracking.thisWeekOf(habit.target)}</span>
          </p>
          <p className="mt-1.5 text-xs text-muted">{count >= habit.target ? t.tracking.weeklyMet : t.tracking.weeklyLeft(habit.target - count)}</p>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(mon, i);
          const on = logFor(state.logs, d, habit.id).value >= 1;
          const isSel = d === date;
          const future = d > today;
          return (
            <div key={d} className="flex flex-col items-center gap-1.5">
              <span
                className={cn("grid aspect-square w-full max-w-10 place-items-center rounded-xl transition-all", !on && "bg-surface-2", isSel && !on && "ring-2 ring-offset-2 ring-offset-[var(--surface)]", future && "opacity-40")}
                style={on ? { background: color, color: "white", boxShadow: `0 6px 14px -8px ${color}` } : isSel ? ({ "--tw-ring-color": `${color}88` } as React.CSSProperties) : undefined}
              >
                {on && <Check size={15} strokeWidth={3} />}
              </span>
              <span className={cn("text-[10px] font-medium", isSel ? "text-text" : "text-subtle")}>{f.date.weekdayNarrow(d)}</span>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => actions.setCheck(habit.id, !done, date)}
        disabled={date > today}
        className="flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition active:scale-[0.97]"
        style={done ? { background: `${color}18`, color } : { background: color, color: "white" }}
      >
        {done ? t.tracking.runLogged : t.tracking.logRun}
      </button>
    </div>
  );
}
