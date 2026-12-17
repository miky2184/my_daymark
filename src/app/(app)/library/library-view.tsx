"use client";

import { BookMarked, BookOpenCheck, LibraryBig, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BookCover } from "@/components/library/book-cover";
import { Stars } from "@/components/library/stars";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import type { Book } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import type { LibraryStats } from "@/lib/services/library";
import { clamp } from "@/lib/utils";

type Shelf = "to_read" | "completed" | "abandoned";

export function LibraryView({ books, stats }: { books: Book[]; stats: LibraryStats }) {
  const { t, f } = useI18n();
  const [shelf, setShelf] = useState<Shelf>("to_read");
  const reading = books.filter((b) => b.status === "reading");
  const shelved = books.filter((b) => b.status === shelf);
  const count = (s: Book["status"]) => books.filter((b) => b.status === s).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.library.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.library.subtitle}</p>
        </div>
        <Link href="/library/add" className="inline-flex h-11 items-center gap-2 rounded-full bg-royal px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(36,99,235,0.8)] hover:bg-[#1f57d6]">
          <Plus size={16} /> {t.library.addBook}
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat Icon={BookMarked} label={t.library.stats.readingNow} value={f.int(stats.reading)} color="var(--color-royal)" />
        <Stat Icon={BookOpenCheck} label={t.library.stats.finishedIn(stats.year)} value={f.int(stats.completedThisYear)} color="var(--color-lime)" />
        <Stat Icon={LibraryBig} label={t.library.stats.finishedTotal} value={f.int(stats.booksCompleted)} color="var(--color-amber)" />
        <Stat Icon={BookMarked} label={t.library.stats.pagesThisYear} value={f.int(stats.pagesThisYear)} color="var(--color-violet)" />
      </div>

      <section>
        <h2 className="mb-3 px-1 font-display text-lg font-semibold">{t.library.currentlyReading}</h2>
        {reading.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {reading.map((b) => (
              <ReadingCard key={b.id} book={b} />
            ))}
          </div>
        ) : (
          <Card className="p-6 text-sm text-muted">{t.library.nothingInProgress}</Card>
        )}
      </section>

      <Card className="p-5 sm:p-6">
        <CardHeader
          title={t.library.shelves}
          action={
            <Segmented<Shelf>
              value={shelf}
              onChange={setShelf}
              options={[
                { value: "to_read", label: `${t.library.status.to_read} · ${f.int(count("to_read"))}` },
                { value: "completed", label: `${t.library.status.completed} · ${f.int(count("completed"))}` },
                { value: "abandoned", label: `${t.library.status.abandoned} · ${f.int(count("abandoned"))}` },
              ]}
            />
          }
        />
        {shelved.length ? (
          <ul className="mt-5 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
            {shelved.map((b) => (
              <li key={b.id}>
                <Link href={`/library/${b.id}`} className="group block">
                  <BookCover title={b.title} author={b.author} coverUrl={b.coverUrl} className="transition group-hover:-translate-y-1" />
                  <p className="mt-2 line-clamp-2 text-[13px] font-medium leading-snug">{b.title}</p>
                  <p className="line-clamp-1 text-[11px] text-muted">{b.author || t.library.unknownAuthor}</p>
                  {b.status === "completed" && (
                    <div className="mt-1 flex items-center gap-1.5">
                      <Stars value={b.rating} size={11} />
                      {b.finishedOn && <span className="text-[10px] text-subtle">{f.date.dayMonth(b.finishedOn)}</span>}
                    </div>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-5 text-sm text-muted">{t.library.emptyShelf[shelf]}</p>
        )}
      </Card>
    </div>
  );
}

function ReadingCard({ book }: { book: Book }) {
  const { t, f } = useI18n();
  const ratio = book.totalPages ? book.currentPage / book.totalPages : 0;
  return (
    <Link href={`/library/${book.id}`} className="card group flex gap-4 p-4 transition hover:-translate-y-0.5">
      <BookCover title={book.title} author={book.author} coverUrl={book.coverUrl} className="w-20 shrink-0 sm:w-24" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="line-clamp-2 font-display text-base font-semibold leading-snug">{book.title}</p>
        <p className="line-clamp-1 text-xs text-muted">{book.author || t.library.unknownAuthor}</p>
        <div className="mt-auto">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-muted">{book.totalPages ? t.library.pageOf(f.int(book.currentPage), f.int(book.totalPages)) : t.library.page(f.int(book.currentPage))}</span>
            {book.totalPages > 0 && <span className="font-semibold">{f.number(clamp(ratio), { style: "percent" })}</span>}
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--track)]">
            <div className="h-full rounded-full bg-amber transition-[width] duration-700" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </div>
          {book.startedOn && <p className="mt-1.5 text-[11px] text-subtle">{t.library.startedOn(f.date.dayMonth(book.startedOn))}</p>}
        </div>
      </div>
    </Link>
  );
}

function Stat({ Icon, label, value, color }: { Icon: typeof BookMarked; label: string; value: string; color: string }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)`, color }}>
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="font-display text-xl font-semibold leading-none">{value}</p>
        <p className="mt-1 text-xs leading-tight text-muted">{label}</p>
      </div>
    </Card>
  );
}
