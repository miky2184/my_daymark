/**
 * Starter categories and habit templates (ARCHITECTURE.md §3, brief §4).
 * User-facing text lives in the message catalogue (messages/habits.ts); pass `t` to the helpers below.
 */
import type { Messages } from "@/lib/i18n/messages";
import { addDays, type ISODate } from "./dates";
import type { BrandColor, Category, HabitType, HabitVisual, Slot } from "./types";

export type DefaultCategoryKey = keyof Messages["categories"]["defaults"];

/** `name` is the canonical (English) name stored for system categories created before localisation. */
export const DEFAULT_CATEGORIES: { key: DefaultCategoryKey; name: string; color: BrandColor; icon: string }[] = [
  { key: "health", name: "Health & Wellness", color: "lime", icon: "HeartPulse" },
  { key: "fitness", name: "Fitness & Sport", color: "ember", icon: "Dumbbell" },
  { key: "nutrition", name: "Nutrition", color: "lagoon", icon: "Salad" },
  { key: "mind", name: "Mindfulness", color: "violet", icon: "Wind" },
  { key: "care", name: "Personal Care", color: "rose", icon: "Sparkles" },
  { key: "learning", name: "Learning & Knowledge", color: "amber", icon: "BookOpen" },
  { key: "productivity", name: "Productivity", color: "indigo", icon: "Zap" },
  { key: "lifestyle", name: "Lifestyle", color: "royal", icon: "Leaf" },
];

type TemplateKey = keyof Messages["templates"]["items"];
type TemplateUnit = keyof Messages["templates"]["units"];
type TemplateSlotKey = keyof Messages["templates"]["slots"];

/** A starter habit. Name, description, unit and slot labels come from `localizeTemplate`. */
export interface HabitTemplate {
  key: TemplateKey;
  category: DefaultCategoryKey;
  type: HabitType;
  visual: HabitVisual;
  target: number;
  unit: TemplateUnit | "";
  icon: string;
  color: BrandColor;
  quickAdds?: number[];
  slots?: { key: TemplateSlotKey; group?: "Morning" | "Evening" }[];
  weekdays?: number[];
  period?: "week";
}

export const HABIT_TEMPLATES: HabitTemplate[] = [
  { key: "water", category: "health", type: "quantity", visual: "water_bottle", target: 2000, unit: "ml", icon: "Droplet", color: "lagoon", quickAdds: [150, 250, 500] },
  { key: "reading", category: "learning", type: "quantity", visual: "book", target: 20, unit: "pages", icon: "BookOpen", color: "amber", quickAdds: [5, 10, 20] },
  { key: "steps", category: "fitness", type: "quantity", visual: "steps_ring", target: 10000, unit: "steps", icon: "Footprints", color: "ember", quickAdds: [1000, 2500] },
  {
    key: "teeth", category: "care", type: "counter", visual: "tooth_slots", target: 3, unit: "times", icon: "Sparkles", color: "rose",
    slots: [ { key: "morning" }, { key: "afternoon" }, { key: "evening" } ],
  },
  {
    key: "skin", category: "care", type: "checklist", visual: "skin_ritual", target: 6, unit: "routineSteps", icon: "Sparkles", color: "violet",
    slots: [
      { key: "am-cleanse", group: "Morning" }, { key: "am-serum", group: "Morning" }, { key: "am-spf", group: "Morning" },
      { key: "pm-cleanse", group: "Evening" }, { key: "pm-treat", group: "Evening" }, { key: "pm-moist", group: "Evening" },
    ],
  },
  { key: "eat", category: "nutrition", type: "boolean", visual: "plate", target: 1, unit: "", icon: "Salad", color: "lime" },
  { key: "vitamins", category: "health", type: "boolean", visual: "ring", target: 1, unit: "", icon: "HeartPulse", color: "lime" },
  { key: "stretch", category: "fitness", type: "counter", visual: "ring", target: 2, unit: "sessions", icon: "Activity", color: "ember", quickAdds: [1] },
  { key: "no-alcohol", category: "lifestyle", type: "avoidance", visual: "shield_streak", target: 1, unit: "", icon: "ShieldCheck", color: "royal" },
  { key: "no-smoking", category: "health", type: "avoidance", visual: "shield_streak", target: 1, unit: "", icon: "ShieldCheck", color: "indigo" },
  { key: "no-sweets", category: "nutrition", type: "avoidance", visual: "no_sweets", target: 1, unit: "", icon: "Candy", color: "rose" },
  { key: "no-snacks", category: "nutrition", type: "avoidance", visual: "no_snacks", target: 1, unit: "", icon: "Popcorn", color: "amber" },
  { key: "no-junk", category: "nutrition", type: "avoidance", visual: "shield_streak", target: 1, unit: "", icon: "ShieldCheck", color: "lagoon" },
  { key: "sleep", category: "health", type: "quantity", visual: "moon_sleep", target: 8, unit: "hours", icon: "Moon", color: "indigo", quickAdds: [6, 7, 7.5, 8] },
  { key: "meditate", category: "mind", type: "duration", visual: "breath_orb", target: 10, unit: "min", icon: "Wind", color: "violet", quickAdds: [5, 10] },
  { key: "workout", category: "fitness", type: "duration", visual: "ring", target: 45, unit: "min", icon: "Dumbbell", color: "ember", quickAdds: [15, 30] },
  { key: "run", category: "fitness", type: "frequency", visual: "week_dots", target: 3, unit: "runs", icon: "Activity", color: "ember", period: "week" },
  { key: "swim", category: "fitness", type: "frequency", visual: "week_dots", target: 2, unit: "swims", icon: "Droplet", color: "lagoon", period: "week" },
];

/** Visuals compatible with each scoring type (ADR-004). */
export const VISUALS_BY_TYPE: Record<HabitType, HabitVisual[]> = {
  boolean: ["plate", "ring"],
  quantity: ["ring", "water_bottle", "book", "steps_ring", "moon_sleep"],
  counter: ["ring", "tooth_slots"],
  duration: ["breath_orb", "ring"],
  checklist: ["skin_ritual"],
  avoidance: ["shield_streak", "no_sweets", "no_snacks"],
  frequency: ["week_dots"],
};

/** Display order of the scoring types; labels are `t.habitTypes[type]`. */
export const HABIT_TYPES: HabitType[] = ["boolean", "quantity", "counter", "duration", "checklist", "avoidance", "frequency"];

export const ICON_CHOICES = ["Droplet", "BookOpen", "Footprints", "Sparkles", "Salad", "ShieldCheck", "Wind", "Activity", "Dumbbell", "HeartPulse", "Leaf", "Zap", "Moon", "Candy", "Popcorn"];

/** Template text in the viewer's language: what the picker shows and what prefills the form. */
export function localizeTemplate(tpl: HabitTemplate, t: Messages): { name: string; description: string; unit: string; slots?: Slot[] } {
  const text = t.templates.items[tpl.key];
  return {
    name: text.name,
    description: text.description,
    unit: tpl.unit ? t.templates.units[tpl.unit] : "",
    slots: tpl.slots?.map((s) => ({ key: s.key, label: t.templates.slots[s.key], ...(s.group ? { group: s.group } : {}) })),
  };
}

/** A system category shows its default name in the viewer's language; any other name is user data. */
export function categoryLabel(c: Pick<Category, "name" | "key">, t: Messages): string {
  return c.key ? t.categories.defaults[c.key] : c.name;
}

/** Recognises an untouched system category by its stored default name, in any language. */
export function systemCategoryKey(name: string, defaultsByLocale: Messages["categories"]["defaults"][]): DefaultCategoryKey | undefined {
  for (const c of DEFAULT_CATEGORIES) {
    if (c.name === name || defaultsByLocale.some((d) => d[c.key] === name)) return c.key;
  }
  return undefined;
}

/** A calendar day falling on ISO weekday `iso` (1 = Monday), for formatting weekday names. */
export const weekdayDate = (iso: number): ISODate => addDays("2024-01-01", iso - 1); // 2024-01-01 was a Monday
