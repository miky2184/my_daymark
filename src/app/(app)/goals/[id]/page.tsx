import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { GoalHeader, GoalNotFound } from "../goal-header";
import { loadGoal } from "../load";
import { GoalDetail } from "./goal-detail";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Goal" };

export default function GoalPage({ params }: PageProps<"/goals/[id]">) {
  return (
    <div className="space-y-5">
      <GoalHeader />
      <Suspense fallback={<Skeleton className="h-96 rounded-[22px]" />}>
        <GoalData params={params} />
      </Suspense>
    </div>
  );
}

async function GoalData({ params }: { params: PageProps<"/goals/[id]">["params"] }) {
  const { id } = await params;
  const goal = await loadGoal(id);
  return goal ? <GoalDetail goal={goal} /> : <GoalNotFound />;
}
