import type { Metadata } from "next";
import { GoalForm } from "@/components/goals/goal-form";
import { GoalHeader } from "../goal-header";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "New goal" };

export default function NewGoalPage() {
  return (
    <div className="space-y-5">
      <GoalHeader heading="newGoal" />
      <GoalForm />
    </div>
  );
}
