import {
  BookOpen, BookOpenCheck, CalendarCheck, CalendarRange, Crown, Droplets, Flame, Gem, LibraryBig, Medal, ShieldCheck, Sparkles, Trophy,
  type LucideIcon,
} from "lucide-react";
import type { AchievementKey, AchievementProgress } from "@/lib/domain/achievements";
import type { Format } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { cn, r2 } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  "calendar-check": CalendarCheck,
  medal: Medal,
  flame: Flame,
  "calendar-range": CalendarRange,
  droplets: Droplets,
  "shield-check": ShieldCheck,
  "book-open-check": BookOpenCheck,
  "book-open": BookOpen,
  "library-big": LibraryBig,
  trophy: Trophy,
  crown: Crown,
  gem: Gem,
};

export function AchievementIcon({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? Trophy;
  return <Icon size={size} strokeWidth={2.1} />;
}

/** Ring + medallion. Locked badges stay calm (no greyed-out shame), just unfilled. */
export function AchievementBadge({ a, size = 56 }: { a: AchievementProgress; size?: number }) {
  const r = size / 2 - 3;
  const C = r2(2 * Math.PI * r);
  const color = `var(--color-${a.def.color})`;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth="3" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={r2(C * (1 - a.progress))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span
        className={cn("grid place-items-center rounded-full transition", a.unlocked ? "text-white" : "text-subtle")}
        style={{ width: size - 16, height: size - 16, background: a.unlocked ? color : "var(--surface-2)" }}
      >
        <AchievementIcon name={a.def.icon} size={Math.round(size / 3.1)} />
      </span>
    </span>
  );
}

/** Name and description in the viewer's language, by the achievement's stable key. */
export function achievementText(key: AchievementKey, t: Messages) {
  return t.achievements.items[key];
}

export function progressLabel(a: AchievementProgress, t: Messages, f: Format) {
  const m = t.achievements;
  if (a.unlocked) return m.unlocked;
  const { unit, target } = a.def;
  if (unit === "%") return m.percentOf(a.current, target);
  return m.progress(f.int(a.current), f.int(target), unit ? m.units[unit](target) : "");
}
