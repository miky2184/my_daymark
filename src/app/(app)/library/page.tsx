import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { todayIn } from "@/lib/domain/dates";
import { libraryStats, listBooks } from "@/lib/services/library";
import { LibraryView } from "./library-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "My Library" };

export default function LibraryPage() {
  return (
    <Suspense fallback={<LibrarySkeleton />}>
      <LibraryData />
    </Suspense>
  );
}

async function LibraryData() {
  const user = await requireUser();
  const [books, stats] = await Promise.all([listBooks(db, user.id), libraryStats(db, user.id, todayIn(user.timezone))]);
  return <LibraryView books={books} stats={stats} />;
}

function LibrarySkeleton() {
  return (
    <div className="space-y-5" aria-busy>
      <Skeleton className="h-16 w-72" />
      <Skeleton className="h-28 rounded-[22px]" />
      <Skeleton className="h-72 rounded-[22px]" />
    </div>
  );
}
