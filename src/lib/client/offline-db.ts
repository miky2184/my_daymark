/**
 * Tiny IndexedDB wrapper for offline use (no dependency):
 *  - outbox:   entries not yet acknowledged by /api/sync, per user
 *  - snapshot: the last server state seen, per user, so a reload works offline
 * Every function degrades to a no-op when IndexedDB is unavailable (private mode, old browsers).
 */
import type { ProgressEntry } from "@/lib/domain/types";
import type { AppData } from "@/lib/services/app-data";

const DB_NAME = "daymark";
const VERSION = 1;

export interface OutboxRow {
  id: string;
  userId: string;
  entry: ProgressEntry;
}

export interface Snapshot {
  userId: string;
  /** ISO time the server state was current. */
  savedAt: string;
  data: AppData;
}

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  opening ??= new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" }).createIndex("userId", "userId");
      if (!db.objectStoreNames.contains("snapshot")) db.createObjectStore("snapshot", { keyPath: "userId" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return opening;
}

function run<T>(store: "outbox" | "snapshot", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined);
        try {
          const tx = db.transaction(store, mode);
          const req = fn(tx.objectStore(store));
          tx.oncomplete = () => resolve(req ? req.result : undefined);
          tx.onerror = () => resolve(undefined);
          tx.onabort = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      }),
  );
}

export async function outboxLoad(userId: string): Promise<ProgressEntry[]> {
  const rows = await run<OutboxRow[]>("outbox", "readonly", (s) => s.index("userId").getAll(userId));
  return (rows ?? []).map((r) => r.entry);
}

export function outboxAdd(userId: string, entries: ProgressEntry[]) {
  return run("outbox", "readwrite", (s) => {
    for (const entry of entries) s.put({ id: entry.id, userId, entry } satisfies OutboxRow);
  });
}

export function outboxRemove(ids: string[]) {
  return run("outbox", "readwrite", (s) => {
    for (const id of ids) s.delete(id);
  });
}

export function snapshotLoad(userId: string) {
  return run<Snapshot>("snapshot", "readonly", (s) => s.get(userId));
}

export function snapshotSave(snapshot: Snapshot) {
  return run("snapshot", "readwrite", (s) => {
    s.put(snapshot);
  });
}

/** Sign-out: forget everything this device stored for any user. */
export async function clearOfflineData() {
  await run("outbox", "readwrite", (s) => {
    s.clear();
  });
  await run("snapshot", "readwrite", (s) => {
    s.clear();
  });
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_USER_DATA" });
  if (typeof caches !== "undefined") {
    for (const key of await caches.keys().catch(() => [] as string[])) if (key.startsWith("daymark-pages-")) await caches.delete(key);
  }
}
