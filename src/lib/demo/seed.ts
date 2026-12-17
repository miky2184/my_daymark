/**
 * DEMO DATA — used only by the Phase 2 prototype and, later, by the
 * database seed (flagged `is_demo`). Generates a believable year of history
 * relative to "today" with a deterministic PRNG.
 */
import { addDays, dateRange, diffDays, isoWeekday, startOfWeek, type ISODate } from "@/lib/domain/dates";
import type { Book, Category, DayLog, DayLogs, Habit } from "@/lib/domain/types";

export const DEMO_CATEGORIES: Category[] = [
  { id: "health", name: "Health & Wellness", color: "lime", icon: "HeartPulse" },
  { id: "fitness", name: "Fitness & Sport", color: "ember", icon: "Dumbbell" },
  { id: "nutrition", name: "Nutrition", color: "lagoon", icon: "Salad" },
  { id: "mind", name: "Mindfulness", color: "violet", icon: "Wind" },
  { id: "care", name: "Personal Care", color: "rose", icon: "Sparkles" },
  { id: "learning", name: "Learning & Knowledge", color: "amber", icon: "BookOpen" },
  { id: "productivity", name: "Productivity", color: "indigo", icon: "Zap" },
  { id: "lifestyle", name: "Lifestyle", color: "royal", icon: "Leaf" },
];

export const DEMO_BOOK_ID = "book-atomic";

export function demoHabits(today: ISODate): Habit[] {
  const ago = (n: number) => addDays(today, -n);
  return [
    {
      id: "water", name: "Hydration", description: "Drink 2 litres of water", categoryId: "health",
      type: "quantity", visual: "water_bottle", target: 2000, unit: "ml", color: "lagoon", icon: "Droplet",
      status: "active", startDate: ago(400), quickAdds: [150, 250, 500],
    },
    {
      id: "reading", name: "Reading", description: "Read 20 pages", categoryId: "learning",
      type: "quantity", visual: "book", target: 20, unit: "pages", color: "amber", icon: "BookOpen",
      status: "active", startDate: ago(400), quickAdds: [5, 10, 20], linkedBookId: DEMO_BOOK_ID,
    },
    {
      id: "steps", name: "Steps", description: "Walk 10,000 steps", categoryId: "fitness",
      type: "quantity", visual: "steps_ring", target: 10000, unit: "steps", color: "ember", icon: "Footprints",
      status: "active", startDate: ago(400), quickAdds: [1000, 2500],
    },
    {
      id: "teeth", name: "Brush teeth", description: "Three times a day", categoryId: "care",
      type: "counter", visual: "tooth_slots", target: 3, unit: "times", color: "rose", icon: "Sparkles",
      status: "active", startDate: ago(400),
      slots: [
        { key: "morning", label: "Morning" },
        { key: "afternoon", label: "Afternoon" },
        { key: "evening", label: "Evening" },
      ],
    },
    {
      id: "skin", name: "Skin routine", description: "Morning and evening ritual", categoryId: "care",
      type: "checklist", visual: "skin_ritual", target: 6, unit: "steps", color: "violet", icon: "Sparkles",
      status: "active", startDate: ago(210),
      slots: [
        { key: "am-cleanse", label: "Cleanse", group: "Morning" },
        { key: "am-serum", label: "Vitamin C", group: "Morning" },
        { key: "am-spf", label: "SPF", group: "Morning" },
        { key: "pm-cleanse", label: "Cleanse", group: "Evening" },
        { key: "pm-retinol", label: "Retinol", group: "Evening" },
        { key: "pm-moist", label: "Moisturise", group: "Evening" },
      ],
    },
    {
      id: "eat", name: "Eat clean", description: "Whole foods, no junk", categoryId: "nutrition",
      type: "boolean", visual: "plate", target: 1, unit: "", color: "lime", icon: "Salad",
      status: "active", startDate: ago(400),
    },
    {
      id: "alcohol", name: "No alcohol", description: "Alcohol-free days", categoryId: "lifestyle",
      type: "avoidance", visual: "shield_streak", target: 1, unit: "", color: "royal", icon: "ShieldCheck",
      status: "active", startDate: ago(400),
    },
    {
      id: "meditate", name: "Meditation", description: "10 mindful minutes", categoryId: "mind",
      type: "duration", visual: "breath_orb", target: 10, unit: "min", color: "violet", icon: "Wind",
      status: "active", startDate: ago(75), quickAdds: [5, 10], weekdays: [1, 2, 3, 4, 5, 6, 7],
    },
    {
      id: "run", name: "Running", description: "Run 3 times a week", categoryId: "fitness",
      type: "frequency", visual: "week_dots", target: 3, unit: "runs", color: "ember", icon: "Activity",
      status: "active", startDate: ago(300), period: "week",
    },
  ];
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_P: Record<string, number> = {
  water: 0.78, reading: 0.68, steps: 0.58, teeth: 0.8, skin: 0.72, eat: 0.62, meditate: 0.6,
};

/** Days (counted back from yesterday) forced complete, so the demo shows meaningful streaks. */
const FORCED_STREAK: Record<string, number> = { water: 12, reading: 8, teeth: 5 };
const ALCOHOL_LAST_VIOLATION_DAYS_AGO = 16;

export function generateDemoLogs(habits: Habit[], today: ISODate, nowMinute: number): DayLogs {
  const rand = mulberry32(20261216);
  const logs: DayLogs = {};
  const yearAgo = addDays(today, -370);

  for (const date of dateRange(yearAgo, addDays(today, -1))) {
    const daysAgo = diffDays(today, date);
    const trend = 0.72 + 0.28 * (1 - daysAgo / 370); // getting more consistent over time
    const weekend = isoWeekday(date) >= 6;
    const day: Record<string, DayLog> = {};

    for (const h of habits) {
      if (date < h.startDate) continue;
      const forced = FORCED_STREAK[h.id] !== undefined && daysAgo <= FORCED_STREAK[h.id];
      const brokeStreak = FORCED_STREAK[h.id] !== undefined && daysAgo === FORCED_STREAK[h.id] + 1;
      let p = (BASE_P[h.id] ?? 0.7) * trend;
      if (weekend && (h.id === "steps" || h.id === "eat")) p *= 0.82;
      if (daysAgo <= 3) p = Math.max(p, 0.9); // a strong recent stretch for the demo
      const hit = forced || (!brokeStreak && rand() < p);
      const log: DayLog = { value: 0, done: [], events: [] };

      switch (h.type) {
        case "quantity":
        case "duration": {
          const ratio = hit ? 1 + rand() * 0.25 : 0.3 + rand() * 0.6;
          const step = h.unit === "ml" ? 50 : h.unit === "steps" ? 10 : 1;
          log.value = Math.round((h.target * ratio) / step) * step;
          break;
        }
        case "counter":
          log.done = (h.slots ?? []).filter((_, i) => hit || i < 1 + Math.floor(rand() * 2)).map((s) => s.key);
          break;
        case "checklist":
          log.done = (h.slots ?? []).filter(() => hit || rand() < 0.55).map((s) => s.key);
          if (!hit && log.done.length === (h.slots?.length ?? 0)) log.done.pop();
          break;
        case "boolean":
          log.value = hit ? 1 : 0;
          break;
        case "avoidance": {
          const violated =
            daysAgo === ALCOHOL_LAST_VIOLATION_DAYS_AGO ||
            (daysAgo > ALCOHOL_LAST_VIOLATION_DAYS_AGO && rand() < (weekend ? 0.16 : 0.04));
          log.state = violated ? "violated" : "kept";
          break;
        }
        case "frequency":
          break; // filled per week below
      }
      if (h.type !== "frequency") day[h.id] = log;
    }
    logs[date] = day;
  }

  // Frequency habits: pick run days per week, mostly meeting the target.
  for (const h of habits.filter((x) => x.type === "frequency")) {
    for (let w = startOfWeek(h.startDate); w < startOfWeek(today); w = addDays(w, 7)) {
      const runs = rand() < 0.74 ? h.target : Math.floor(rand() * h.target);
      const candidates = [2, 4, 6, 7, 1, 3, 5];
      for (const wd of candidates.slice(0, runs)) {
        const d = addDays(w, wd - 1);
        if (d < h.startDate || d >= today) continue;
        logs[d] = logs[d] ?? {};
        logs[d][h.id] = { value: 1, done: [], events: [] };
      }
    }
    // This week: ran on Monday (if before today) to show partial progress.
    const mon = startOfWeek(today);
    if (mon < today) logs[mon] = { ...logs[mon], [h.id]: { value: 1, done: [], events: [] } };
  }

  logs[today] = demoToday(nowMinute);
  addYesterdayEvents(logs, today);
  return logs;
}

/** Today's partial progress, shaped by the current time so nothing happens "in the future". */
function demoToday(now: number): Record<string, DayLog> {
  const at = (m: number) => Math.min(m, Math.max(0, now - 5));
  const before = (m: number) => now >= m;
  const day: Record<string, DayLog> = {};
  const ev = (habitId: string, minute: number, label: string) => ({ id: `${habitId}-${minute}-${label}`, habitId, minute: at(minute), label });

  const water = [ [7 * 60 + 20, 500], [10 * 60 + 5, 300], [13 * 60 + 40, 500] ].filter(([m]) => before(m));
  day.water = { value: water.reduce((s, [, v]) => s + v, 0), done: [], events: water.map(([m, v]) => ev("water", m, `+${v} ml`)) };
  day.teeth = { value: 0, done: before(7 * 60 + 30) ? ["morning"] : [], events: before(7 * 60 + 30) ? [ev("teeth", 7 * 60 + 30, "Morning brush")] : [] };
  day.skin = {
    value: 0,
    done: before(7 * 60 + 40) ? ["am-cleanse", "am-serum", "am-spf"] : [],
    events: before(7 * 60 + 40) ? [ev("skin", 7 * 60 + 40, "Morning ritual complete")] : [],
  };
  day.reading = { value: before(8 * 60 + 15) ? 12 : 0, done: [], events: before(8 * 60 + 15) ? [ev("reading", 8 * 60 + 15, "Read 12 pages")] : [] };
  day.steps = { value: Math.round(Math.min(1, now / (19 * 60)) * 7480), done: [], events: before(18 * 60) ? [ev("steps", 18 * 60, "Synced 7,480 steps")] : [] };
  day.meditate = { value: before(6 * 60 + 50) ? 10 : 0, done: [], events: before(6 * 60 + 50) ? [ev("meditate", 6 * 60 + 50, "10 min session")] : [] };
  day.eat = { value: 0, done: [], events: [] };
  day.alcohol = { value: 0, done: [], events: [] };
  return day;
}

function addYesterdayEvents(logs: DayLogs, today: ISODate) {
  const y = logs[addDays(today, -1)];
  if (!y) return;
  const add = (id: string, minute: number, label: string) => {
    if (y[id]) y[id].events.push({ id: `y-${id}-${minute}`, habitId: id, minute, label });
  };
  add("water", 20 * 60 + 10, "Goal reached · 2,000 ml");
  add("reading", 22 * 60 + 30, `Read ${y.reading?.value ?? 20} pages`);
  add("alcohol", 23 * 60 + 30, "Alcohol-free day");
  add("teeth", 22 * 60 + 45, "Evening brush");
}

export function demoBook(today: ISODate): Book {
  return {
    id: DEMO_BOOK_ID,
    title: "Atomic Habits",
    author: "James Clear",
    totalPages: 320,
    currentPage: 184,
    status: "reading",
    startedOn: addDays(today, -11),
  };
}
