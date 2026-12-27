import { z } from "zod";
import { MAX_REMINDER_TIMES, TIME_RE, toMinutes } from "@/lib/domain/reminders";
import { WEARABLE_ACTIVITIES } from "@/lib/domain/types";
import { getMessages, type Messages } from "@/lib/i18n/messages";

const color = z.enum(["lime", "lagoon", "amber", "ember", "rose", "royal", "indigo", "violet"]);
const type = z.enum(["boolean", "quantity", "counter", "duration", "checklist", "avoidance", "frequency"]);
const visual = z.enum(["water_bottle", "book", "steps_ring", "tooth_slots", "skin_ritual", "plate", "shield_streak", "breath_orb", "week_dots", "moon_sleep", "no_sweets", "no_snacks", "ring"]);

/**
 * Habit form schema with messages in the given language (server and client alike).
 * Issues without a specific message fall back to `errors.invalid` when parsed with `habitErrorMap(t)`.
 */
export function habitSchema(t: Messages) {
  const e = t.habitForm.errors;
  const hhmm = z.string().regex(TIME_RE, e.invalidTime);
  const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, e.invalidDate);
  const slot = z.object({
    key: z.string().trim().min(1).max(40).regex(/^[a-z0-9-]+$/),
    label: z.string().trim().min(1, e.stepName).max(40),
    group: z.string().trim().max(40).optional(),
  });
  return z
    .object({
      name: z.string().trim().min(1, e.nameRequired).max(60, e.nameTooLong),
      description: z.string().trim().max(160, e.descriptionTooLong).optional().default(""),
      categoryId: z.string().uuid().nullable(),
      type,
      visual,
      target: z.coerce.number(e.targetPositive).positive(e.targetPositive).max(1_000_000, e.targetTooHigh),
      unit: z.string().trim().max(20, e.unitTooLong).default(""),
      icon: z.string().min(1).max(40),
      color,
      startDate: isoDate,
      endDate: isoDate.nullable().optional(),
      weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
      slots: z.array(slot).max(12, e.tooManySteps).optional(),
      quickAdds: z.array(z.coerce.number().positive().max(100_000)).max(4).optional(),
      linkedBookId: z.string().uuid().nullable().optional(),
      templateKey: z.string().max(40).optional(),
      reminder: z
        .discriminatedUnion("kind", [
          z.object({ kind: z.literal("times"), times: z.array(hhmm).min(1, e.addTime).max(MAX_REMINDER_TIMES, e.tooManyTimes) }),
          z.object({ kind: z.literal("interval"), every: z.coerce.number().int().min(1).max(12), from: hhmm, to: hhmm }),
        ])
        .nullable()
        .optional(),
      wearableActivity: z.enum(WEARABLE_ACTIVITIES).nullable().optional(),
    })
    .superRefine((v, ctx) => {
      if (v.endDate && v.endDate < v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: e.endBeforeStart });
      if ((v.type === "checklist" || (v.type === "counter" && v.slots?.length)) && !v.slots?.length)
        ctx.addIssue({ code: "custom", path: ["slots"], message: e.addStep });
      if (v.type === "checklist" && v.slots?.length && v.target !== v.slots.length)
        ctx.addIssue({ code: "custom", path: ["target"], message: e.routineTarget });
      if (v.reminder?.kind === "interval" && toMinutes(v.reminder.to) <= toMinutes(v.reminder.from))
        ctx.addIssue({ code: "custom", path: ["reminder"], message: e.reminderRange });
      if (v.reminder?.kind === "times" && new Set(v.reminder.times).size !== v.reminder.times.length)
        ctx.addIssue({ code: "custom", path: ["reminder"], message: e.timesUnique });
      if (v.slots?.length && new Set(v.slots.map((s) => s.key)).size !== v.slots.length)
        ctx.addIssue({ code: "custom", path: ["slots"], message: e.stepsUnique });
    });
}

/** Per-parse fallback for issues the schema leaves generic (enum, uuid, …): `schema.safeParse(input, { error: habitErrorMap(t) })`. */
export const habitErrorMap = (t: Messages) => () => t.habitForm.errors.invalid;

/** English instance, kept for callers that only need the parsed shape (scripts, tests). */
export const habitInputSchema = habitSchema(getMessages("en"));

export type HabitInput = z.infer<typeof habitInputSchema>;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color,
  icon: z.string().min(1).max(40),
});
