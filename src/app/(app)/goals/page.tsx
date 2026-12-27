import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { listGoals } from "@/lib/services/goals";
import { GoalsView } from "./goals-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage() {
  return (
    <Suspense fallback={<GoalsSkeleton />}>
      <GoalsData />
    </Suspense>
  );
}

async function GoalsData() {
  const user = await requireUser();
  return <GoalsView goals={await listGoals(db, user.id)} />;
}

function GoalsSkeleton() {
  return (
    <div className="space-y-5" aria-busy>
      <Skeleton className="h-16 w-72" />
      <Skeleton className="h-40 rounded-[22px]" />
      <Skeleton className="h-40 rounded-[22px]" />
    </div>
  );
}
