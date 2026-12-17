import {
  Activity, BookOpen, Candy, Droplet, Dumbbell, Footprints, HeartPulse, Leaf, Moon, Popcorn, Salad, ShieldCheck, Sparkles, Wind, Zap,
  type LucideIcon, type LucideProps,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Activity, BookOpen, Candy, Droplet, Dumbbell, Footprints, HeartPulse, Leaf, Moon, Popcorn, Salad, ShieldCheck, Sparkles, Wind, Zap,
};

/** Habit/category icon resolved from its stored key. */
export function HabitIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon {...props} />;
}
