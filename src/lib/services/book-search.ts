import { z } from "zod";
import type { Locale } from "@/lib/i18n/config";

export interface BookSearchResult {
  externalId: string;
  title: string;
  authors: string[];
  year: number | null;
  totalPages: number | null;
  isbn13: string | null;
  coverUrl: string | null;
}

const docSchema = z.object({
  key: z.string(),
  title: z.string(),
  author_name: z.array(z.string()).optional(),
  first_publish_year: z.number().optional(),
  number_of_pages_median: z.number().optional(),
  isbn: z.array(z.string()).optional(),
  cover_i: z.number().optional(),
});
const responseSchema = z.object({ docs: z.array(z.unknown()) });

const cache = new Map<string, { at: number; results: BookSearchResult[] }>();
const TTL = 10 * 60_000;

/**
 * Open Library search (no API key). Results cached in memory for 10 minutes.
 * `lang` (ISO 639-1, the UI language) only makes Open Library prefer editions in that language.
 */
export async function searchOpenLibrary(query: string, fetcher: typeof fetch = fetch, lang?: Locale): Promise<BookSearchResult[]> {
  const key = `${lang ?? ""}:${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.results;

  const isbn = query.replace(/[-\s]/g, "");
  const params = new URLSearchParams({
    fields: "key,title,author_name,first_publish_year,number_of_pages_median,isbn,cover_i",
    limit: "12",
  });
  if (/^\d{10}(\d{3})?$/.test(isbn)) params.set("isbn", isbn);
  else params.set("q", query);
  if (lang) params.set("lang", lang);

  const res = await fetcher(`https://openlibrary.org/search.json?${params}`, {
    headers: { "User-Agent": "MyDaymark/1.0 (self-hosted habit tracker)", Accept: "application/json" },
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`openlibrary ${res.status}`);
  const body = responseSchema.parse(await res.json());
  const results: BookSearchResult[] = [];
  for (const raw of body.docs) {
    const d = docSchema.safeParse(raw);
    if (!d.success) continue;
    const isbn13 = d.data.isbn?.find((i) => /^97[89]\d{10}$/.test(i)) ?? null;
    results.push({
      externalId: d.data.key.slice(0, 80),
      title: d.data.title.slice(0, 200),
      authors: (d.data.author_name ?? []).slice(0, 4).map((a) => a.slice(0, 120)),
      year: d.data.first_publish_year ?? null,
      totalPages: d.data.number_of_pages_median && d.data.number_of_pages_median > 0 ? Math.round(d.data.number_of_pages_median) : null,
      isbn13,
      coverUrl: d.data.cover_i ? `https://covers.openlibrary.org/b/id/${d.data.cover_i}-M.jpg` : null,
    });
  }
  cache.set(key, { at: Date.now(), results });
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return results;
}
