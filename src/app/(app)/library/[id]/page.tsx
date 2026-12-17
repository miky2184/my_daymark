import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { getI18n } from "@/lib/i18n/server";
import { NotFoundError } from "@/lib/services/habits";
import { getBook } from "@/lib/services/library";
import { BookBackLink } from "./book-back-link";
import { BookDetailView } from "./book-detail";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Book" };

export default function BookPage({ params }: PageProps<"/library/[id]">) {
  return (
    <div className="space-y-5">
      <BookBackLink />
      <Suspense fallback={<Skeleton className="h-96 rounded-[22px]" />}>
        <BookData params={params} />
      </Suspense>
    </div>
  );
}

async function BookData({ params }: { params: PageProps<"/library/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <NotFound />;
  const book = await getBook(db, user.id, id).catch((e) => {
    if (e instanceof NotFoundError) return null;
    throw e;
  });
  return book ? <BookDetailView key={`${book.id}:${book.currentPage}`} book={book} /> : <NotFound />;
}

async function NotFound() {
  const { t } = await getI18n();
  return <p className="card p-6 text-sm text-muted">{t.library.detail.notFound}</p>;
}
