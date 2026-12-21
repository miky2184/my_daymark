"use client";

/**
 * Client data store for tracking screens.
 *  - Server data arrives as props (RSC) and is the source of truth.
 *  - Every user action becomes a ProgressEntry with a client-generated id,
 *    applied optimistically with the same fold function the server uses,
 *    then sent in batches to POST /api/sync (idempotent).
 *  - Offline: the pending queue lives in IndexedDB (outbox) until the server
 *    acknowledges it, and the last server state is kept as a snapshot so a
 *    reload without network (page served by the service worker) shows the
 *    latest data instead of the copy baked into the cached HTML.
 */
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { minutesIntoDay, todayIn, type ISODate } from "@/lib/domain/dates";
import { ACHIEVEMENTS } from "@/lib/domain/achievements";
import { applyEntry, compareEntries, inverseEntry } from "@/lib/domain/entries";
import { habitAt } from "@/lib/domain/scoring";
import { emptyLog, type Book, type Category, type DayLogs, type EntryKind, type Habit, type ProgressEntry } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import type { AppData } from "@/lib/services/app-data";
import type { WearableSource } from "@/lib/services/wearables-types";
import { outboxAdd, outboxLoad, outboxRemove, snapshotLoad, snapshotSave } from "./offline-db";

interface Toast {
  id: number;
  message: string;
  tone?: "default" | "error";
  undo?: () => void;
}

export type SyncStatus = "idle" | "syncing" | "offline" | "error";

interface StoreValue {
  ready: true;
  today: ISODate;
  nowMinute: number;
  selected: ISODate;
  setSelected: (d: ISODate) => void;
  state: {
    habits: Habit[];
    categories: Category[];
    logs: DayLogs;
    books: Book[];
    displayName: string;
    isDemo: boolean;
    timezone: string;
    achievements: Record<string, string>;
    booksCompleted: number;
    /** Wearable sources bound to this account (the "Sync" button shows when any). */
    wearables: WearableSource[];
  };
  /** Named at render time from the message catalogue by key (UI language). */
  celebration: { key: string; more: number } | null;
  dismissCelebration: () => void;
  bookFor: (h: Habit) => Book | undefined;
  toast: Toast | null;
  dismissToast: () => void;
  sync: { status: SyncStatus; pending: number };
  /** Pull steps and sleep from Garmin and/or Google Health (last few days). */
  wearableSync: { busy: boolean; run: () => Promise<void> };
  actions: {
    addValue: (habitId: string, amount: number, date?: ISODate) => void;
    /** Replaces the day's value (e.g. hours slept last night) instead of adding to it. */
    setValue: (habitId: string, value: number, date?: ISODate) => void;
    toggleSlot: (habitId: string, key: string, date?: ISODate) => void;
    setCheck: (habitId: string, on: boolean, date?: ISODate) => void;
    setAvoidance: (habitId: string, state: "kept" | "violated" | undefined, date?: ISODate) => void;
  };
}

const StoreContext = createContext<StoreValue | null>(null);

/** Device names as people know them; Google Health data comes from a Fitbit. */
export const WEARABLE_NAMES: Record<WearableSource, string> = { garmin: "Garmin", google: "Fitbit" };

/** Server data older than this is reloaded when the app comes back to the foreground. */
const STALE_MS = 5 * 60_000;

function deviceId() {
  let id = localStorage.getItem("daymark-device");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("daymark-device", id);
  }
  return id;
}

interface SyncResponse {
  accepted: string[];
  rejected: { id: string; reason: string }[];
  days: { habitId: string; date: ISODate; log: DayLogs[string][string] }[];
  books: Book[];
  /** Keys only; the name comes from the client's message catalogue. */
  unlocked?: { key: string }[];
  serverTime: string;
}

export function AppStoreProvider({ initial, children }: { initial: AppData; children: ReactNode }) {
  const router = useRouter();
  const { t, f } = useI18n();
  const [serverLogs, setServerLogs] = useState<DayLogs>(initial.logs);
  const [books, setBooks] = useState<Book[]>(initial.books);
  const [pending, setPending] = useState<ProgressEntry[]>([]);
  const [selected, setSelected] = useState<ISODate>(initial.today);
  const [clientToday, setClientToday] = useState<ISODate>(initial.today);
  const [nowMinute, setNowMinute] = useState(initial.nowMinute);
  const [toast, setToast] = useState<Toast | null>(null);
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [earned, setEarned] = useState<Record<string, string>>(initial.achievements);
  const [celebration, setCelebration] = useState<StoreValue["celebration"]>(null);
  const celebrationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef(false);
  const retry = useRef(0);
  const pendingRef = useRef<ProgressEntry[]>([]);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  useLayoutEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  // `source` is the newest server state known: fresh props (navigation / router.refresh
  // after an edit) or the IndexedDB snapshot when the page itself came from the offline cache.
  const [source, setSource] = useState<AppData>(initial);
  const [serverAsOf, setServerAsOf] = useState(initial.generatedAt);
  const serverAsOfRef = useRef(serverAsOf);
  useLayoutEffect(() => {
    serverAsOfRef.current = serverAsOf;
  }, [serverAsOf]);
  const [lastInitial, setLastInitial] = useState(initial);
  if (lastInitial !== initial) {
    setLastInitial(initial);
    // In-session props always come straight from the server, so they are never older.
    setSource(initial);
    setServerAsOf(initial.generatedAt);
    setServerLogs(initial.logs);
    setBooks(initial.books);
    setEarned(initial.achievements);
  }
  const userId = source.user.id;
  const timezone = source.user.timezone;
  const today = clientToday > source.today ? clientToday : source.today;

  const habitsById = useMemo(() => new Map(source.habits.map((h) => [h.id, h])), [source.habits]);

  const showToast = useCallback((message: string, opts?: { undo?: () => void; tone?: Toast["tone"] }) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, ...opts });
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const celebrate = useCallback((list: { key: string }[]) => {
    // Each unlock is celebrated once per device, wherever it was earned (sync, library, another tab).
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem("daymark-celebrated") ?? "[]");
    } catch {}
    const fresh = list.filter((u) => !seen.includes(u.key));
    if (!fresh.length) return;
    localStorage.setItem("daymark-celebrated", JSON.stringify([...seen, ...fresh.map((u) => u.key)].slice(-100)));
    if (celebrationTimer.current) clearTimeout(celebrationTimer.current);
    setCelebration({ key: fresh[0].key, more: fresh.length - 1 });
    celebrationTimer.current = setTimeout(() => setCelebration(null), 6000);
  }, []);

  // Unlocks from the last few minutes not yet celebrated here (e.g. a book just finished in the library).
  useEffect(() => {
    const recent = Object.entries(earned)
      .filter(([key, at]) => Date.now() - Date.parse(at) < 10 * 60_000 && ACHIEVEMENTS.some((a) => a.key === key))
      .map(([key]) => ({ key }));
    if (!recent.length) return;
    const t = setTimeout(() => celebrate(recent), 600);
    return () => clearTimeout(t);
  }, [earned, celebrate]);

  /* --------------------------------------------------------------- sync */
  /** Merge recomputed days, books and unlocks returned by the server. */
  const applyServer = useCallback(
    (data: Pick<SyncResponse, "days" | "books" | "unlocked" | "serverTime">) => {
      setServerLogs((cur) => {
        const next = { ...cur };
        for (const d of data.days) next[d.date] = { ...(next[d.date] ?? {}), [d.habitId]: d.log };
        return next;
      });
      if (data.books.length) setBooks((cur) => cur.map((b) => data.books.find((x) => x.id === b.id) ?? b));
      setServerAsOf(data.serverTime);
      if (data.unlocked?.length) {
        const at = data.serverTime;
        setEarned((cur) => ({ ...cur, ...Object.fromEntries(data.unlocked!.map((u) => [u.key, at])) }));
        celebrate(data.unlocked);
      }
    },
    [celebrate],
  );

  const [wearBusy, setWearBusy] = useState(false);
  const runWearables = useCallback(async () => {
    if (wearBusy) return;
    setWearBusy(true);
    const problem = (source: WearableSource | null | undefined, code?: string) => {
      const name = source ? WEARABLE_NAMES[source] : t.tracking.wearList(Object.values(WEARABLE_NAMES));
      return code === "auth" ? t.tracking.wearAuth(name) : code === "rate_limited" ? t.tracking.wearRateLimited : t.tracking.wearUnreachable(name);
    };
    try {
      const res = await fetch("/api/wearables/sync", { method: "POST" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json().catch(() => null)) as
        | (SyncResponse & { updated: number; lastSync?: Partial<Record<WearableSource, string | null>>; failed?: { source: WearableSource; code: string }[]; error?: string; source?: WearableSource | null })
        | null;
      if (!res.ok || !data) {
        showToast(problem(data?.source, data?.error), { tone: "error" });
        return;
      }
      applyServer(data);
      let message = data.updated ? t.tracking.wearSynced(data.updated) : t.tracking.wearUpToDate;
      const uploads = Object.entries(data.lastSync ?? {})
        .filter((e): e is [WearableSource, string] => !!e[1])
        .map(([source, at]) => t.tracking.wearUploadAt(WEARABLE_NAMES[source], f.dateTime(at, { hour: "2-digit", minute: "2-digit", ...(at.slice(0, 10) < today ? { day: "numeric", month: "short" } : {}) })));
      // "The watch last uploaded at 10:53" explains a count that did not move.
      if (!data.updated && uploads.length) message += t.tracking.wearLastUpload(t.tracking.wearList(uploads));
      for (const x of data.failed ?? []) message += ` ${problem(x.source, x.code)}`;
      showToast(message, data.failed?.length ? { tone: "error" } : undefined);
    } catch {
      showToast(problem(null), { tone: "error" });
    } finally {
      setWearBusy(false);
    }
  }, [wearBusy, router, showToast, applyServer, t, f, today]);

  const flush = useCallback(async () => {
    if (inflight.current) return;
    const batch = pendingRef.current;
    if (!batch.length) return;
    inflight.current = true;
    setStatus("syncing");
    try {
      if (!navigator.onLine) throw new Error("offline");
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: deviceId(), entries: batch }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) throw new Error(`sync ${res.status}`);
      const data = (await res.json()) as SyncResponse;
      const done = new Set([...data.accepted, ...data.rejected.map((r) => r.id)]);
      applyServer(data);
      setPending((cur) => cur.filter((e) => !done.has(e.id)));
      void outboxRemove([...done]);
      if (data.rejected.length) showToast(t.tracking.syncRejected, { tone: "error" });
      retry.current = 0;
      setStatus("idle");
    } catch (err) {
      // No response at all (no network, server unreachable) = offline; a bad response = error.
      setStatus(!navigator.onLine || err instanceof TypeError || (err as Error).message === "offline" ? "offline" : "error");
      retry.current = Math.min(retry.current + 1, 5); // 2 s … 32 s
      setTimeout(() => void flushRef.current(), 1000 * 2 ** retry.current);
    } finally {
      inflight.current = false;
    }
  }, [router, showToast, applyServer, t]);
  useLayoutEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Debounced flush whenever new entries are queued.
  useEffect(() => {
    if (!pending.length || inflight.current) return;
    const t = setTimeout(() => void flushRef.current(), 350);
    return () => clearTimeout(t);
  }, [pending]);

  useEffect(() => {
    const online = () => {
      retry.current = 0;
      void flushRef.current();
    };
    const visible = () => {
      if (document.visibilityState !== "visible") return;
      online();
      // Back after a while: reload server data (background Garmin sync, Shortcuts, other devices).
      if (navigator.onLine && !pendingRef.current.length && Date.now() - Date.parse(serverAsOfRef.current) > STALE_MS) router.refresh();
    };
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visible);
    const check = () => {
      setNowMinute(minutesIntoDay(timezone));
      const t = todayIn(timezone);
      if (t > today) {
        // Midnight rollover, or a page restored from the offline cache on a later day.
        setClientToday(t);
        setSelected((s) => (s === today ? t : s));
        router.refresh();
      }
    };
    check();
    const tick = setInterval(check, 60_000);
    return () => {
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visible);
      clearInterval(tick);
    };
  }, [timezone, today, router]);

  // Restore the offline outbox and, if newer than the page's own data, the last snapshot.
  useEffect(() => {
    let cancelled = false;
    void Promise.all([snapshotLoad(userId), outboxLoad(userId)]).then(([snap, queued]) => {
      if (cancelled) return;
      if (snap && snap.savedAt > initial.generatedAt && snap.data.user.id === userId) {
        setSource(snap.data);
        setServerAsOf(snap.savedAt);
        setServerLogs(snap.data.logs);
        setBooks(snap.data.books);
        if (snap.data.achievements) setEarned(snap.data.achievements);
      }
      if (queued.length) {
        setPending((cur) => {
          const have = new Set(cur.map((e) => e.id));
          return [...queued.filter((e) => !have.has(e.id)), ...cur];
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, initial.generatedAt]);

  // Keep the snapshot current (debounced): server-confirmed data only, never pending entries.
  useEffect(() => {
    const t = setTimeout(() => {
      void snapshotSave({ userId, savedAt: serverAsOf, data: { ...source, logs: serverLogs, books, achievements: earned } });
    }, 800);
    return () => clearTimeout(t);
  }, [userId, serverAsOf, source, serverLogs, books, earned]);

  /* --------------------------------------------------------------- derived state */
  const logs = useMemo(() => {
    if (!pending.length) return serverLogs;
    const next: DayLogs = { ...serverLogs };
    const minute = minutesIntoDay(timezone);
    for (const e of [...pending].sort(compareEntries)) {
      const h = habitsById.get(e.habitId);
      if (!h) continue;
      const day = (next[e.localDate] = { ...(next[e.localDate] ?? {}) });
      day[e.habitId] = applyEntry(day[e.habitId] ?? emptyLog(), e, minute);
    }
    return next;
  }, [serverLogs, pending, habitsById, timezone]);
  const logsRef = useRef(logs);
  useLayoutEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  /* --------------------------------------------------------------- actions */
  const enqueue = useCallback(
    (entry: Omit<ProgressEntry, "id" | "occurredAt">, opts?: { toast?: string }) => {
      const h = habitsById.get(entry.habitId);
      if (!h) return;
      const before = logsRef.current[entry.localDate]?.[entry.habitId] ?? emptyLog();
      const e: ProgressEntry = { ...entry, id: crypto.randomUUID(), occurredAt: new Date().toISOString() };
      setPending((cur) => [...cur, e]);
      void outboxAdd(userId, [e]);
      // Optimistic book progress for a linked Reading habit (server returns the authoritative value).
      if (e.kind === "add" && h.linkedBookId) {
        setBooks((cur) =>
          cur.map((b) => (b.id === h.linkedBookId ? { ...b, currentPage: Math.min(b.totalPages || Infinity, Math.max(0, b.currentPage + Number(e.value ?? 0))) } : b)),
        );
      }
      if (opts?.toast) {
        showToast(opts.toast, {
          undo: () => {
            const inv = inverseEntry(e, before, crypto.randomUUID(), new Date().toISOString());
            setPending((cur) => [...cur, inv]);
            void outboxAdd(userId, [inv]);
            if (inv.kind === "add" && h.linkedBookId) {
              setBooks((cur) => cur.map((b) => (b.id === h.linkedBookId ? { ...b, currentPage: Math.max(0, b.currentPage + Number(inv.value ?? 0)) } : b)));
            }
          },
        });
      }
    },
    [habitsById, showToast, userId],
  );

  const actions = useMemo<StoreValue["actions"]>(() => {
    const day = (d?: ISODate) => d ?? selected;
    const name = (id: string) => habitsById.get(id)?.name ?? "";
    const make = (habitId: string, date: ISODate, kind: EntryKind, extra: Partial<ProgressEntry> = {}) => ({ habitId, localDate: date, kind, ...extra });
    return {
      addValue: (habitId, amount, date) => {
        const h = habitsById.get(habitId);
        const unit = h ? habitAt(h, day(date)).unit : "";
        enqueue(make(habitId, day(date), "add", { value: amount }), {
          toast: `${name(habitId)}: ${amount > 0 ? "+" : ""}${f.number(amount)} ${unit}`.trim(),
        });
      },
      setValue: (habitId, value, date) => {
        const h = habitsById.get(habitId);
        const unit = h ? habitAt(h, day(date)).unit : "";
        enqueue(make(habitId, day(date), "set", { value }), { toast: `${name(habitId)}: ${f.number(value)} ${unit}`.trim() });
      },
      toggleSlot: (habitId, key, date) => {
        const on = !(logsRef.current[day(date)]?.[habitId]?.done ?? []).includes(key);
        enqueue(make(habitId, day(date), "slot", { slotKey: key, value: on ? 1 : 0 }));
      },
      setCheck: (habitId, on, date) => enqueue(make(habitId, day(date), "check", { value: on ? 1 : 0 })),
      setAvoidance: (habitId, st, date) =>
        enqueue(make(habitId, day(date), st ?? "clear"), st === "violated" ? { toast: t.tracking.slipToast(name(habitId)) } : undefined),
    };
  }, [enqueue, selected, habitsById, t, f]);

  const value = useMemo<StoreValue>(
    () => ({
      ready: true,
      today,
      nowMinute,
      selected,
      setSelected,
      state: {
        habits: source.habits,
        categories: source.categories,
        logs,
        books,
        displayName: source.user.displayName,
        isDemo: source.user.isDemo,
        timezone,
        achievements: earned,
        booksCompleted: source.booksCompleted ?? 0,
        wearables: source.wearables ?? [],
      },
      celebration,
      dismissCelebration: () => setCelebration(null),
      bookFor: (h) => (h.linkedBookId ? books.find((b) => b.id === h.linkedBookId) : undefined),
      toast,
      dismissToast: () => setToast(null),
      sync: { status, pending: pending.length },
      wearableSync: { busy: wearBusy, run: runWearables },
      actions,
    }),
    [source, today, timezone, nowMinute, selected, logs, books, earned, celebration, toast, status, pending.length, wearBusy, runWearables, actions],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useAppStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useAppStore must be used inside <AppStoreProvider>");
  return ctx;
}
