"use client";

import { Loader2, PenLine, Search } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { BookCover } from "@/components/library/book-cover";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { useI18n } from "@/lib/i18n/client";
import type { BookSearchResult } from "@/lib/services/book-search";
import { cn } from "@/lib/utils";
import { addBook } from "../actions";

type Status = "to_read" | "reading" | "completed";
const input = "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15";

export function AddBookView() {
  const { t, f } = useI18n();
  const a = t.library.add;
  const [q, setQ] = useState("");
  const [results, setResults] = useState<BookSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("to_read");
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/books/search?q=${encodeURIComponent(query)}`, { signal: ctl.signal });
        if (!res.ok) {
          setSearchError(res.status === 429 ? a.tooMany : res.status === 400 ? a.queryLength : a.unavailable);
          return;
        }
        setResults(((await res.json()) as { results: BookSearchResult[] }).results);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSearchError(navigator.onLine ? a.unavailable : a.offline);
      } finally {
        if (!ctl.signal.aborted) setSearching(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q, a]);

  const save = (payload: Record<string, unknown>) =>
    start(async () => {
      setError(null);
      const r = await addBook({ ...payload, status });
      if (r?.error) setError(r.error);
    });

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-muted">{a.addTo}</span>
          <Segmented<Status>
            size="md"
            value={status}
            onChange={setStatus}
            options={[
              { value: "to_read", label: a.status.to_read },
              { value: "reading", label: a.status.reading },
              { value: "completed", label: a.status.completed },
            ]}
          />
        </div>
        {!manual ? (
          <>
            <label className="relative mt-4 block">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={a.searchPlaceholder} className={cn(input, "pl-10")} aria-label={a.searchLabel} />
              {searching && <Loader2 size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-subtle" />}
            </label>
            <p className="mt-2 text-[11px] text-subtle">{a.privacyNote}</p>
          </>
        ) : (
          <ManualForm onSubmit={(p) => save({ ...p, source: "manual" })} saving={saving} />
        )}
        <button type="button" onClick={() => setManual((m) => !m)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-royal">
          {manual ? <Search size={14} /> : <PenLine size={14} />} {manual ? a.searchInstead : a.enterManually}
        </button>
        {error && <p className="mt-3 text-sm text-rose">{error}</p>}
      </Card>

      {!manual && (searchError || results) && (
        <Card className="p-2 sm:p-3">
          {searchError ? (
            <p className="p-3 text-sm text-muted">{searchError}</p>
          ) : results && results.length === 0 ? (
            <p className="p-3 text-sm text-muted">{a.noMatches}</p>
          ) : (
            <ul className="divide-y divide-line">
              {results?.map((r) => (
                <li key={r.externalId} className="flex items-center gap-3 p-2.5">
                  <BookCover title={r.title} author={r.authors[0]} coverUrl={r.coverUrl} className="w-12 shrink-0" sizes="48px" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium leading-snug">{r.title}</p>
                    <p className="line-clamp-1 text-xs text-muted">
                      {[r.authors.join(", "), r.year, r.totalPages ? `${f.int(r.totalPages)} ${t.library.pageWord(r.totalPages)}` : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => save({ title: r.title, authors: r.authors, isbn13: r.isbn13, coverUrl: r.coverUrl, totalPages: r.totalPages, source: "openlibrary", externalId: r.externalId })}
                    className="h-9 shrink-0 rounded-full bg-royal/10 px-4 text-sm font-semibold text-royal hover:bg-royal hover:text-white disabled:opacity-50"
                  >
                    {t.common.add}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function ManualForm({ onSubmit, saving }: { onSubmit: (p: { title: string; authors: string[]; totalPages: number | null; isbn13: string | null }) => void; saving: boolean }) {
  const { t } = useI18n();
  const m = t.library.add.manual;
  return (
    <form
      className="mt-4 grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const pages = Number(f.get("pages"));
        onSubmit({
          title: String(f.get("title") ?? ""),
          authors: String(f.get("authors") ?? "")
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean),
          totalPages: pages > 0 ? pages : null,
          isbn13: String(f.get("isbn") ?? "").replace(/[-\s]/g, "") || null,
        });
      }}
    >
      <input name="title" required placeholder={m.title} className={cn(input, "sm:col-span-2")} aria-label={m.title} />
      <input name="authors" placeholder={m.authorsPlaceholder} className={input} aria-label={m.authors} />
      <input name="pages" type="number" min={1} placeholder={m.pages} className={input} aria-label={m.totalPages} />
      <input name="isbn" placeholder={m.isbnPlaceholder} className={input} aria-label={m.isbn} />
      <button disabled={saving} className="h-11 rounded-full bg-royal px-5 text-sm font-semibold text-white disabled:opacity-60">
        {t.library.addBook}
      </button>
    </form>
  );
}
