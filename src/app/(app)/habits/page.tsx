import type { Metadata } from "next";
import { HabitsView } from "./habits-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Habits" };

export default function HabitsPage() {
  return <HabitsView />;
}
