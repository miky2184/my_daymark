import { z } from "zod";
import type { Messages } from "@/lib/i18n/messages";

const color = z.enum(["lime", "lagoon", "amber", "ember", "rose", "royal", "indigo", "violet"]);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.coerce.number().finite().min(-1_000_000).max(1_000_000);

/** Goal form, with messages in the given language. */
export function goalSchema(t: Messages) {
  const e = t.goals.errors;
  return z
    .object({
      name: z.string().trim().min(1, e.nameRequired).max(60, e.nameTooLong),
      kind: z.enum(["target", "accumulate"]),
      unit: z.string().trim().max(12, e.unitTooLong).default(""),
      color,
      source: z.enum(["manual", "garmin_weight"]).default("manual"),
      startValue: amount.nullable().optional(),
      targetValue: amount,
      rate: z.coerce.number().finite().positive(e.ratePositive).max(1_000_000).nullable().optional(),
      period: z.enum(["week", "month"]).nullable().optional(),
      startDate: isoDate,
      habitIds: z.array(z.string().uuid()).max(12).default([]),
    })
    .superRefine((v, ctx) => {
      if (v.kind === "target" && v.startValue == null) ctx.addIssue({ code: "custom", path: ["startValue"], message: e.startRequired });
      if (v.kind === "target" && v.startValue != null && v.startValue === v.targetValue) ctx.addIssue({ code: "custom", path: ["targetValue"], message: e.targetEqualsStart });
      if (v.kind === "accumulate" && !v.period) ctx.addIssue({ code: "custom", path: ["period"], message: e.periodRequired });
      if (v.kind === "accumulate" && v.targetValue <= 0) ctx.addIssue({ code: "custom", path: ["targetValue"], message: e.amountPositive });
      if (v.kind === "accumulate" && v.source !== "manual") ctx.addIssue({ code: "custom", path: ["source"], message: e.invalid });
    });
}

export type GoalInput = z.infer<ReturnType<typeof goalSchema>>;

export const goalEntrySchema = z.object({
  date: isoDate,
  value: amount,
});
