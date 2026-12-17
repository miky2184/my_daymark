import type { Metadata } from "next";
import { HabitDetail } from "./habit-detail";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Habit" };

export default function HabitPage() {
  return <HabitDetail />;
}
