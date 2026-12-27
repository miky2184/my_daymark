"use client";

import { Check, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Segmented } from "@/components/ui/segmented";
import { addCategory, saveHabit, type HabitFormState } from "@/app/(app)/habits/actions";
import { HabitIcon } from "@/components/habits/icon";
import { HabitCard } from "@/components/tracking/habit-card";
import { useAppStore } from "@/lib/client/store";
import {
  categoryLabel, HABIT_TEMPLATES, HABIT_TYPES, ICON_CHOICES, localizeTemplate, VISUALS_BY_TYPE, weekdayDate, type HabitTemplate,
} from "@/lib/domain/templates";
import { MAX_REMINDER_TIMES, fromMinutes, reminderMinutes, type HabitReminder } from "@/lib/domain/reminders";
import { BRAND_HEX, WEARABLE_ACTIVITIES, type BrandColor, type DayLog, type Habit, type HabitType, type HabitVisual, type Slot, type WearableActivity } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const COLORS = Object.keys(BRAND_HEX) as BrandColor[];
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
/** Slot groups are structural keys (the tracking card groups by them); only their labels are translated. */
const SLOT_GROUPS = [
  { value: "Morning", label: "morning" },
  { value: "Evening", label: "evening" },
  { value: "", label: "anytime" },
] as const;

interface FormValues {
  name: string;
  description: string;
  categoryId: string | null;
  type: HabitType;
  visual: HabitVisual;
  target: number;
  unit: string;
  icon: string;
  color: BrandColor;
  startDate: string;
  endDate: string;
  weekdays: number[];
  slots: Slot[];
  quickAdds: number[];
  linkedBookId: string | null;
  templateKey?: string;
  reminder: ReminderValues;
  wearableActivity: WearableActivity | null;
}

interface ReminderValues {
  mode: "off" | HabitReminder["kind"];
  times: string[];
  every: number;
  from: string;
  to: string;
}

const REMINDER_DEFAULTS: ReminderValues = { mode: "off", times: ["21:00"], every: 3, from: "09:00", to: "21:00" };

function reminderValues(r: HabitReminder | null | undefined): ReminderValues {
  if (!r) return REMINDER_DEFAULTS;
  return r.kind === "times" ? { ...REMINDER_DEFAULTS, mode: "times", times: r.times } : { ...REMINDER_DEFAULTS, mode: "interval", every: r.every, from: r.from, to: r.to };
}

function reminderPayload(v: ReminderValues): HabitReminder | null {
  if (v.mode === "times") return { kind: "times", times: v.times.filter(Boolean) };
  if (v.mode === "interval") return { kind: "interval", every: v.every, from: v.from, to: v.to };
  return null;
}

function fromHabit(h: Habit): FormValues {
  return {
    name: h.name, description: h.description ?? "", categoryId: h.categoryId || null, type: h.type, visual: h.visual,
    target: h.target, unit: h.unit, icon: h.icon, color: h.color, startDate: h.startDate, endDate: h.endDate ?? "",
    weekdays: h.weekdays ?? [], slots: h.slots ?? [], quickAdds: h.quickAdds ?? [], linkedBookId: h.linkedBookId ?? null,
    reminder: reminderValues(h.reminder),
    wearableActivity: h.wearableActivity ?? null,
  };
}

const slugify = (s: string, i: number) => (s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "step") + (i ? `-${i}` : "");

export function HabitForm({ habit }: { habit?: Habit }) {
  const { state, today } = useAppStore();
  const { t, f } = useI18n();
  const [values, setValues] = useState<FormValues>(() =>
    habit
      ? fromHabit(habit)
      : {
          name: "", description: "", categoryId: state.categories[0]?.id ?? null, type: "boolean", visual: "ring", target: 1, unit: "",
          icon: "Sparkles", color: "royal", startDate: today, endDate: "", weekdays: [], slots: [], quickAdds: [], linkedBookId: null, reminder: REMINDER_DEFAULTS,
          wearableActivity: null,
        },
  );
  const [applyFrom, setApplyFrom] = useState<"today" | "tomorrow">("today");
  const [result, setResult] = useState<HabitFormState>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof FormValues>(k: K, v: FormValues[K]) => setValues((cur) => ({ ...cur, [k]: v }));
  const err = (k: string) => result.fieldErrors?.[k];

  const applyTemplate = (tpl: HabitTemplate) => {
    // Prefilled in the current language; once saved, name, unit and step labels are the user's own text.
    const text = localizeTemplate(tpl, t);
    const cat = state.categories.find((c) => c.key === tpl.category);
    setValues({
      name: text.name, description: text.description, categoryId: cat?.id ?? values.categoryId, type: tpl.type, visual: tpl.visual, target: tpl.target,
      unit: text.unit, icon: tpl.icon, color: tpl.color, startDate: values.startDate, endDate: "", weekdays: tpl.weekdays ?? [], slots: text.slots ?? [],
      quickAdds: tpl.quickAdds ?? [], linkedBookId: tpl.visual === "book" ? (state.books.find((b) => b.status === "reading")?.id ?? null) : null, templateKey: tpl.key,
      reminder: values.reminder,
      wearableActivity: values.wearableActivity,
    });
  };

  const changeType = (type: HabitType) => {
    const visual = VISUALS_BY_TYPE[type].includes(values.visual) ? values.visual : VISUALS_BY_TYPE[type][0];
    setValues((cur) => ({
      ...cur,
      type,
      visual,
      target: type === "boolean" || type === "avoidance" ? 1 : type === "checklist" ? Math.max(1, cur.slots.length) : cur.target > 1 ? cur.target : type === "frequency" ? 3 : type === "duration" ? 10 : 1,
      unit: type === "duration" ? t.templates.units.min : type === "frequency" ? t.templates.units.times : type === "boolean" || type === "avoidance" ? "" : cur.unit,
      slots: type === "checklist" && !cur.slots.length ? [{ key: "step", label: t.habitForm.defaultStep, group: "Morning" }] : cur.slots,
    }));
  };

  const payload = () => {
    const seen = new Set<string>();
    const slots = values.slots.map((s) => {
      let key = s.key || slugify(`${s.group ? s.group.slice(0, 2) : ""} ${s.label}`, 0);
      for (let i = 1; seen.has(key); i++) key = slugify(`${s.group ? s.group.slice(0, 2) : ""} ${s.label}`, i);
      seen.add(key);
      return { ...s, key };
    });
    return {
      ...values,
      slots: values.type === "checklist" || (values.type === "counter" && slots.length) ? slots : undefined,
      target: values.type === "checklist" ? slots.length : values.type === "counter" && slots.length ? slots.length : values.target,
      quickAdds: ["quantity", "duration", "counter"].includes(values.type) && values.quickAdds.length ? values.quickAdds : undefined,
      weekdays: values.type !== "frequency" && values.weekdays.length && values.weekdays.length < 7 ? values.weekdays : undefined,
      endDate: values.endDate || null,
      reminder: reminderPayload(values.reminder),
      linkedBookId: values.visual === "book" ? values.linkedBookId : null,
      wearableActivity: values.type === "boolean" || values.type === "frequency" ? values.wearableActivity : null,
    };
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveHabit(habit?.id ?? null, payload(), applyFrom);
      if (r) setResult(r);
    });
  };

  const preview = useMemo<Habit>(() => {
    const p = payload();
    return { id: "preview", status: "active", ...p, description: p.description, categoryId: p.categoryId ?? "", slots: p.slots, quickAdds: p.quickAdds, weekdays: p.weekdays } as Habit;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payload derives from values only
  }, [values]);
  const previewLog: DayLog = {
    value: Math.round(preview.target * 0.6),
    done: (preview.slots ?? []).slice(0, Math.ceil((preview.slots?.length ?? 0) / 2)).map((s) => s.key),
    events: [],
    // Avoidance habits look their best on a kept day (struck-through item, streak badge).
    state: preview.type === "avoidance" ? "kept" : undefined,
  };
  const needsTarget = !["boolean", "avoidance", "checklist"].includes(values.type) && !(values.type === "counter" && values.slots.length);

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]" noValidate>
      <div className="space-y-6">
        {!habit && (
          <Section title={t.habitForm.templateSection} hint={t.habitForm.templateHint}>
            <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {HABIT_TEMPLATES.map((tpl) => {
                const c = BRAND_HEX[tpl.color];
                const on = values.templateKey === tpl.key;
                const text = localizeTemplate(tpl, t);
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    title={text.description}
                    onClick={() => applyTemplate(tpl)}
                    className={cn("flex shrink-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-sm font-medium transition", on ? "border-transparent text-white" : "border-line-strong hover:bg-surface-2")}
                    style={on ? { background: c } : undefined}
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full" style={{ background: on ? "rgb(255 255 255 / .2)" : `${c}1c`, color: on ? "white" : c }}>
                      <HabitIcon name={tpl.icon} size={14} strokeWidth={2.3} />
                    </span>
                    {text.name}
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        <Section title={t.habitForm.basics}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.habitForm.name} error={err("name")}>
              <input className={input} value={values.name} maxLength={60} onChange={(e) => set("name", e.target.value)} placeholder={t.habitForm.namePlaceholder} />
            </Field>
            <CategoryField value={values.categoryId} onChange={(v) => set("categoryId", v)} />
            <Field label={t.habitForm.description} className="sm:col-span-2" error={err("description")}>
              <input className={input} value={values.description} maxLength={160} onChange={(e) => set("description", e.target.value)} placeholder={t.habitForm.descriptionPlaceholder} />
            </Field>
          </div>
        </Section>

        <Section title={t.habitForm.measured}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {HABIT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => changeType(type)}
                aria-pressed={values.type === type}
                className={cn("rounded-2xl border p-3 text-left transition", values.type === type ? "border-royal bg-royal/[0.06] ring-1 ring-royal" : "border-line-strong hover:bg-surface-2")}
              >
                <p className="text-sm font-semibold">{t.habitTypes[type].label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">{t.habitTypes[type].hint}</p>
              </button>
            ))}
          </div>

          {VISUALS_BY_TYPE[values.type].length > 1 && (
            <div className="mt-4">
              <p className={labelCls}>{t.habitForm.visual}</p>
              <div className="flex flex-wrap gap-2">
                {VISUALS_BY_TYPE[values.type].map((v) => (
                  <Chip key={v} on={values.visual === v} onClick={() => set("visual", v)}>
                    {t.habitForm.visuals[v]}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {needsTarget && (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label={values.type === "frequency" ? t.habitForm.timesPerWeek : t.habitForm.dailyTarget} error={err("target")}>
                <input className={input} type="number" min={0.5} step="any" inputMode="decimal" value={values.target} onChange={(e) => set("target", Number(e.target.value))} />
              </Field>
              {values.type !== "frequency" && (
                <Field label={t.habitForm.unit} error={err("unit")}>
                  <input className={input} value={values.unit} maxLength={20} onChange={(e) => set("unit", e.target.value)} placeholder={t.habitForm.unitPlaceholder} />
                </Field>
              )}
              {["quantity", "duration", "counter"].includes(values.type) && (
                <Field label={t.habitForm.quickAdds} hint={t.habitForm.quickAddsHint}>
                  <input
                    className={input}
                    defaultValue={values.quickAdds.join(", ")}
                    onBlur={(e) => set("quickAdds", e.target.value.split(",").map((x) => Number(x.trim())).filter((n) => n > 0).slice(0, 4))}
                    placeholder="150, 250, 500"
                  />
                </Field>
              )}
            </div>
          )}

          {(values.type === "checklist" || values.type === "counter") && (
            <div className="mt-4">
              <p className={labelCls}>{values.type === "checklist" ? t.habitForm.routineSteps : t.habitForm.namedMoments}</p>
              <SlotsEditor slots={values.slots} grouped={values.type === "checklist"} onChange={(s) => set("slots", s)} />
              {err("slots") && <p className="mt-1 text-xs text-rose">{err("slots")}</p>}
            </div>
          )}

          {values.visual === "book" && (
            <Field label={t.habitForm.linkedBook} hint={t.habitForm.linkedBookHint} className="mt-4">
              <select className={input} value={values.linkedBookId ?? ""} onChange={(e) => set("linkedBookId", e.target.value || null)}>
                <option value="">{t.habitForm.noBook}</option>
                {[...state.books]
                  .filter((b) => b.status === "reading" || b.status === "to_read" || b.id === values.linkedBookId)
                  .sort((a, b) => Number(a.status !== "reading") - Number(b.status !== "reading"))
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                      {b.author ? ` — ${b.author}` : ""}
                      {b.status !== "reading" ? ` · ${t.library.status[b.status]}` : ""}
                    </option>
                  ))}
              </select>
            </Field>
          )}
        </Section>

        <Section title={t.habitForm.schedule}>
          {values.type !== "frequency" && (
            <div>
              <p className={labelCls}>{t.habitForm.days}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Chip on={!values.weekdays.length || values.weekdays.length === 7} onClick={() => set("weekdays", [])}>
                  {t.habitForm.everyDay}
                </Chip>
                <span className="mx-1 h-5 w-px bg-line-strong" />
                {WEEKDAYS.map((wd) => {
                  const on = values.weekdays.includes(wd);
                  return (
                    <button
                      key={wd}
                      type="button"
                      aria-pressed={on}
                      aria-label={f.cap(f.date.weekdayLong(weekdayDate(wd)))}
                      onClick={() => set("weekdays", on ? values.weekdays.filter((x) => x !== wd) : [...values.weekdays, wd].sort())}
                      className={cn("grid h-9 w-9 place-items-center rounded-full text-sm font-semibold transition", on ? "bg-royal text-white" : "bg-surface-2 text-muted hover:text-text")}
                    >
                      {f.date.weekdayNarrow(weekdayDate(wd)).toLocaleUpperCase(f.tag)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">{t.habitForm.unscheduledHint}</p>
            </div>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t.habitForm.startDate} error={err("startDate")}>
              <input className={input} type="date" value={values.startDate} disabled={!!habit} onChange={(e) => set("startDate", e.target.value)} />
            </Field>
            <Field label={t.habitForm.endDate} error={err("endDate")}>
              <input className={input} type="date" value={values.endDate} min={values.startDate} onChange={(e) => set("endDate", e.target.value)} />
            </Field>
          </div>
        </Section>

        {state.wearables.includes("garmin") && (values.type === "boolean" || values.type === "frequency") && (
          <Section title={t.habitForm.activity} hint={t.habitForm.activityHint}>
            <select
              className={input}
              aria-label={t.habitForm.activity}
              value={values.wearableActivity ?? ""}
              onChange={(e) => set("wearableActivity", (e.target.value || null) as WearableActivity | null)}
            >
              <option value="">{t.habitForm.activityNone}</option>
              {WEARABLE_ACTIVITIES.map((a) => (
                <option key={a} value={a}>
                  {t.habitForm.activities[a]}
                </option>
              ))}
            </select>
          </Section>
        )}

        <ReminderSection
          value={values.reminder}
          onChange={(r) => set("reminder", r)}
          slotCount={values.type === "checklist" || values.type === "counter" ? values.slots.length : 0}
          error={err("reminder")}
        />

        <Section title={t.habitForm.appearance}>
          <p className={labelCls}>{t.habitForm.icon}</p>
          <div className="flex flex-wrap gap-2">
            {ICON_CHOICES.map((i) => (
              <button
                key={i}
                type="button"
                aria-label={t.habitForm.icons[i as keyof typeof t.habitForm.icons] ?? i}
                aria-pressed={values.icon === i}
                onClick={() => set("icon", i)}
                className={cn("grid h-10 w-10 place-items-center rounded-2xl transition", values.icon === i ? "text-white" : "bg-surface-2 text-muted hover:text-text")}
                style={values.icon === i ? { background: BRAND_HEX[values.color] } : undefined}
              >
                <HabitIcon name={i} size={18} />
              </button>
            ))}
          </div>
          <p className={cn(labelCls, "mt-4")}>{t.habitForm.colour}</p>
          <div className="flex flex-wrap gap-2.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={t.habitForm.colors[c]}
                aria-pressed={values.color === c}
                onClick={() => set("color", c)}
                className="grid h-9 w-9 place-items-center rounded-full ring-offset-2 ring-offset-[var(--surface)] transition"
                style={{ background: BRAND_HEX[c], boxShadow: values.color === c ? `0 0 0 2px var(--surface), 0 0 0 4px ${BRAND_HEX[c]}` : undefined }}
              >
                {values.color === c && <Check size={16} strokeWidth={3} className="text-white" />}
              </button>
            ))}
          </div>
        </Section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-8 xl:self-start">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-subtle">{t.habitForm.preview}</p>
        <div className="pointer-events-none select-none" aria-hidden>
          <HabitCard habit={preview} log={previewLog} ratio={0.6} date={today} scheduled />
        </div>

        {habit && (
          <div className="card p-4">
            <p className="text-sm font-semibold">{t.habitForm.applyFrom}</p>
            <p className="mt-0.5 text-xs text-muted">{t.habitForm.applyFromHint}</p>
            <div className="mt-3 flex gap-2">
              <Chip on={applyFrom === "today"} onClick={() => setApplyFrom("today")}>{t.common.today}</Chip>
              <Chip on={applyFrom === "tomorrow"} onClick={() => setApplyFrom("tomorrow")}>{t.common.tomorrow}</Chip>
            </div>
          </div>
        )}

        {result.error && (
          <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-sm text-rose">
            {result.error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-royal font-semibold text-white shadow-[0_12px_28px_-12px_rgb(36_99_235/0.8)] transition hover:bg-[#1f57d6] disabled:opacity-70"
        >
          {pending ? <LoaderCircle size={18} className="animate-spin" /> : habit ? t.habitForm.saveChanges : t.habitForm.create}
        </button>
      </aside>
    </form>
  );
}

/* ------------------------------------------------------------------ pieces */

const input =
  "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15 disabled:opacity-60";
const labelCls = "mb-2 block text-xs font-semibold text-muted";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, error, className, children }: { label: string; hint?: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block", className)}>
      <span className={labelCls}>
        {label}
        {hint && <span className="ml-1.5 font-normal text-subtle">{hint}</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs text-rose">{error}</span>}
    </label>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("h-9 rounded-full px-3.5 text-sm font-medium transition", on ? "bg-ink text-white dark:bg-white dark:text-ink" : "bg-surface-2 text-muted hover:text-text")}>
      {children}
    </button>
  );
}

function SlotsEditor({ slots, grouped, onChange }: { slots: Slot[]; grouped: boolean; onChange: (s: Slot[]) => void }) {
  const { t } = useI18n();
  const update = (i: number, patch: Partial<Slot>) => onChange(slots.map((s, j) => (j === i ? { ...s, ...patch, key: patch.label !== undefined && !s.key ? "" : s.key } : s)));
  return (
    <div className="space-y-2">
      {slots.map((s, i) => (
        <div key={i} className="flex gap-2">
          {grouped && (
            <select className={cn(input, "w-36")} value={s.group ?? ""} onChange={(e) => update(i, { group: e.target.value || undefined })}>
              {SLOT_GROUPS.map((g) => (
                <option key={g.value} value={g.value}>
                  {t.habitForm.slotGroups[g.label]}
                </option>
              ))}
            </select>
          )}
          <input className={input} value={s.label} maxLength={40} onChange={(e) => update(i, { label: e.target.value })} placeholder={t.habitForm.stepPlaceholder} />
          <button type="button" aria-label={t.habitForm.removeStep} onClick={() => onChange(slots.filter((_, j) => j !== i))} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-subtle hover:bg-rose/10 hover:text-rose">
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {slots.length < 12 && (
        <button
          type="button"
          onClick={() => onChange([...slots, { key: "", label: "", group: grouped ? "Evening" : undefined }])}
          className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium text-royal hover:bg-royal/10"
        >
          <Plus size={15} /> {t.habitForm.addStep}
        </button>
      )}
    </div>
  );
}

function CategoryField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { state } = useAppStore();
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<BrandColor>("royal");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (adding) {
    return (
      <div>
        <span className={labelCls}>{t.categories.newCategory}</span>
        <div className="flex gap-2">
          <input className={input} autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t.categories.namePlaceholder} />
          <select className={cn(input, "w-28")} value={color} onChange={(e) => setColor(e.target.value as BrandColor)}>
            {COLORS.map((c) => (
              <option key={c} value={c}>
                {t.habitForm.colors[c]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={pending || !name.trim()}
            onClick={() =>
              start(async () => {
                const r = await addCategory({ name, color, icon: "Sparkles" });
                if (r.error) setError(r.error);
                else {
                  onChange(r.id ?? null);
                  setAdding(false);
                }
              })
            }
            className="h-11 shrink-0 rounded-xl bg-royal px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {t.common.add}
          </button>
        </div>
        {error && <span className="mt-1 block text-xs text-rose">{error}</span>}
      </div>
    );
  }
  return (
    <Field label={t.categories.label}>
      <div className="flex gap-2">
        <select className={input} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{t.categories.none}</option>
          {state.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryLabel(c, t)}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setAdding(true)} aria-label={t.categories.newCategory} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line-strong text-muted hover:text-text">
          <Plus size={16} />
        </button>
      </div>
    </Field>
  );
}

function ReminderSection({ value, onChange, slotCount, error }: { value: ReminderValues; onChange: (v: ReminderValues) => void; slotCount: number; error?: string }) {
  const { t } = useI18n();
  const h = t.habitForm;
  const patch = (p: Partial<ReminderValues>) => onChange({ ...value, ...p });
  const times = reminderMinutes(reminderPayload(value)).map(fromMinutes);
  const hint = value.mode === "off" ? h.reminderOffHint : value.mode === "times" ? h.reminderTimesHint(value.times.length === slotCount ? slotCount : 0) : h.reminderIntervalHint;

  return (
    <Section title={h.reminders}>
      <Segmented
        size="md"
        value={value.mode}
        onChange={(mode) => patch({ mode })}
        options={[
          { value: "off", label: h.reminderModes.off },
          { value: "times", label: h.reminderModes.times },
          { value: "interval", label: h.reminderModes.interval },
        ]}
      />
      <p className="mt-3 text-xs text-muted">{hint}</p>

      {value.mode === "times" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {value.times.map((time, i) => (
            <div key={i} className="flex items-center gap-1">
              <input
                className={cn(input, "w-32")}
                type="time"
                aria-label={`${h.reminders} ${i + 1}`}
                value={time}
                onChange={(e) => patch({ times: value.times.map((x, j) => (j === i ? e.target.value : x)) })}
              />
              {value.times.length > 1 && (
                <button type="button" aria-label={h.removeTime} onClick={() => patch({ times: value.times.filter((_, j) => j !== i) })} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-rose">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {value.times.length < MAX_REMINDER_TIMES && (
            <button
              type="button"
              onClick={() => patch({ times: [...value.times, nextTime(value.times)] })}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-dashed border-line-strong px-3.5 text-sm font-medium text-muted hover:text-text"
            >
              <Plus className="h-4 w-4" />
              {h.addTime}
            </button>
          )}
        </div>
      )}

      {value.mode === "interval" && (
        <div className="mt-4 grid grid-cols-3 gap-3 sm:max-w-md">
          <Field label={h.every}>
            <select className={input} value={value.every} onChange={(e) => patch({ every: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {h.hours(n)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={h.from}>
            <input className={input} type="time" value={value.from} onChange={(e) => patch({ from: e.target.value })} />
          </Field>
          <Field label={h.to}>
            <input className={input} type="time" value={value.to} onChange={(e) => patch({ to: e.target.value })} />
          </Field>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-rose">{error}</p>}
      {value.mode !== "off" && times.length > 0 && (
        <p className="mt-3 text-xs text-subtle">
          {h.reminderPreview(times.join(", "))} · {h.reminderNotificationsHint}
        </p>
      )}
    </Section>
  );
}

/** A sensible next time: 4 hours after the last one, within the day. */
function nextTime(times: string[]) {
  const last = times.filter(Boolean).sort().at(-1);
  if (!last) return "09:00";
  const [hh, mm] = last.split(":").map(Number);
  return fromMinutes(Math.min(23 * 60 + 30, hh * 60 + mm + 4 * 60));
}
