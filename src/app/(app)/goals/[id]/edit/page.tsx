import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalForm } from "@/components/goals/goal-form";
import { Skeleton } from "@/components/ui/skeleton";
import { GoalHeader, GoalNotFound } from "../../goal-header";
import { loadGoal } from "../../load";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Edit goal" };

export default async function EditGoalPage({ params }: PageProps<"/goals/[id]/edit">) {
  const { id } = await params;
  return (
    <div className="space-y-5">
      <GoalHeader backTo={`/goals/${id}`} heading="editGoal" />
      <Suspense fallback={<Skeleton className="h-96 rounded-[22px]" />}>
        <EditData id={id} />
      </Suspense>
    </div>
  );
}

async function EditData({ id }: { id: string }) {
  const goal = await loadGoal(id);
  if (!goal) return <GoalNotFound />;
  return <GoalForm goal={goal} />;
}
