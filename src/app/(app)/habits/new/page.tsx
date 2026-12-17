import type { Metadata } from "next";
import { HabitForm } from "@/components/habits/habit-form";
import { NewHabitHeader } from "./new-habit-header";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "New habit" };

export default function NewHabitPage() {
  return (
    <div className="space-y-5">
      <NewHabitHeader />
      <HabitForm />
    </div>
  );
}
