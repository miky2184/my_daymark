"use client";

import { Link2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { BookCover } from "@/components/library/book-cover";
import { Stars } from "@/components/library/stars";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { useI18n } from "@/lib/i18n/client";
import type { BookDetail } from "@/lib/services/library";
import { clamp, cn } from "@/lib/utils";
import { removeBook, saveBook, setPage } from "../actions";

type Status = BookDetail["status"];
const STATUSES: Status[] = ["to_read", "reading", "completed", "abandoned"];
const field = "w-full rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15";

export function BookDetailView({ book }: { book: BookDetail }) {
  const { t, f } = useI18n();
  const d = t.library.detail;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [page, setPageValue] = useState(String(book.currentPage));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ratio = book.totalPages ? book.currentPage / book.totalPages : 0;

  const run = (fn: () => Promise<{ error?: string } | void>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r && r.error) setError(r.error);
    });

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <div className="space-y-4">
        <BookCover title={book.title} author={book.author} coverUrl={book.coverUrl} className="mx-auto w-40 lg:w-full" sizes="(min-width: 1024px) 260px, 160px" />
        {book.linkedHabit && (
          <Link href={`/habits/${book.linkedHabit.id}`} className="card flex items-center gap-2 p-3 text-sm">
            <Link2 size={14} className="text-royal" />
            <span className="min-w-0 flex-1 truncate">
              {d.linkedTo} <strong className="font-semibold">{book.linkedHabit.name}</strong>
            </span>
          </Link>
        )}
      </div>

      <div className="space-y-5">
        <header className="px-1">
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight sm:text-3xl">{book.title}</h1>
          <p className="mt-1 text-sm text-muted">{book.author || t.library.unknownAuthor}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Segmented<Status> size="md" value={book.status} onChange={(s) => run(() => saveBook(book.id, { status: s }))} options={STATUSES.map((s) => ({ value: s, label: t.library.status[s] }))} />
            {book.startedOn && <span className="text-xs text-subtle">{t.library.startedOn(f.date.dayMonth(book.startedOn))}</span>}
            {book.finishedOn && <span className="text-xs text-subtle">· {t.library.finishedOn(f.date.dayMonth(book.finishedOn))}</span>}
          </div>
        </header>

        <Card className="p-5 sm:p-6">
          <CardHeader title={d.progress} subtitle={book.linkedHabit ? d.progressLinkedHint : undefined} />
          <div className="mt-4 flex items-baseline justify-between text-sm">
            <span className="text-muted">{book.totalPages ? t.library.pageOf(f.int(book.currentPage), f.int(book.totalPages)) : t.library.page(f.int(book.currentPage))}</span>
            {book.totalPages > 0 && <span className="font-display text-lg font-semibold">{f.number(clamp(ratio), { style: "percent" })}</span>}
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--track)]">
            <div className="h-full rounded-full bg-amber transition-[width] duration-700" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </div>
          <form
            className="mt-4 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => setPage(book.id, Number(page)));
            }}
          >
            <label className="text-sm text-muted" htmlFor="page">
              {d.onPage}
            </label>
            <input id="page" type="number" min={0} max={book.totalPages || undefined} value={page} onChange={(e) => setPageValue(e.target.value)} className={cn(field, "w-28")} />
            <button disabled={pending || Number(page) === book.currentPage} className="h-10 rounded-full bg-royal px-4 text-sm font-semibold text-white disabled:opacity-50">
              {d.update}
            </button>
            {!book.totalPages && (
              <button type="button" onClick={() => {
                const n = Number(prompt(d.totalPagesPrompt));
                if (n > 0) run(() => saveBook(book.id, { totalPages: n }));
              }} className="text-sm font-medium text-royal">
                {d.setTotalPages}
              </button>
            )}
          </form>
          {error && <p className="mt-2 text-sm text-rose">{error}</p>}
        </Card>

        <Card className="p-5 sm:p-6">
          <CardHeader title={d.yourTake} action={<Stars value={book.rating} onChange={(v) => run(() => saveBook(book.id, { rating: v }))} size={20} />} />
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              run(() => saveBook(book.id, { review: String(form.get("review") ?? ""), notes: String(form.get("notes") ?? "") }));
            }}
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-muted">{d.review}</span>
              <textarea name="review" defaultValue={book.review ?? ""} rows={3} maxLength={4000} className={field} placeholder={d.reviewPlaceholder} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-muted">{d.notes}</span>
              <textarea name="notes" defaultValue={book.notes ?? ""} rows={4} maxLength={8000} className={field} placeholder={d.notesPlaceholder} />
            </label>
            <button disabled={pending} className="h-10 rounded-full bg-surface-2 px-4 text-sm font-semibold hover:bg-royal hover:text-white disabled:opacity-50">
              {d.saveNotes}
            </button>
          </form>
        </Card>

        <Card className="p-5 sm:p-6">
          <CardHeader title={d.sessions} subtitle={book.sessions.length ? undefined : d.sessionsEmpty} />
          {book.sessions.length > 0 && (
            <ul className="mt-3 divide-y divide-line">
              {book.sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{f.date.dayMonth(s.localDate)}</span>
                  <span className="text-muted">
                    {s.fromPage != null && s.toPage != null ? t.library.pageRange(f.int(s.fromPage), f.int(s.toPage)) : null}
                    <strong className={cn("ml-3 font-semibold", s.pagesRead < 0 ? "text-rose" : "text-text")}>
                      {f.number(s.pagesRead, { signDisplay: "exceptZero" })} {t.library.pageWord(s.pagesRead)}
                    </strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="flex items-center gap-3 px-1">
          {confirmDelete ? (
            <>
              <span className="text-sm text-muted">{d.removeConfirm}</span>
              <button onClick={() => run(() => removeBook(book.id))} className="h-9 rounded-full bg-rose px-4 text-sm font-semibold text-white">
                {t.common.remove}
              </button>
              <button onClick={() => setConfirmDelete(false)} className="text-sm text-muted">
                {t.common.cancel}
              </button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-rose">
              <Trash2 size={14} /> {d.removeFromLibrary}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
