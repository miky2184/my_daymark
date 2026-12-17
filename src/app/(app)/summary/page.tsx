import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SummaryView } from "./summary-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Summary" };

export default function SummaryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-[22px]" />}>
      <SummaryView />
    </Suspense>
  );
}
