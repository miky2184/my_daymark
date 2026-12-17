import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";
import type { DB } from "./types";

const globalForDb = globalThis as unknown as { __daymarkSql?: postgres.Sql; __daymarkDb?: DB };

/**
 * One pool per process (survives dev hot reloads), created on first use so that
 * `next build` never needs database credentials (the Docker image is built without them).
 */
function sql(): postgres.Sql {
  globalForDb.__daymarkSql ??= postgres(env().DATABASE_URL, { max: 10, idle_timeout: 30, connect_timeout: 10 });
  return globalForDb.__daymarkSql;
}

function realDb(): DB {
  globalForDb.__daymarkDb ??= drizzle(sql(), { schema }) as unknown as DB;
  return globalForDb.__daymarkDb;
}

export const db: DB = new Proxy({} as DB, {
  get(_, prop) {
    const target = realDb();
    const value = Reflect.get(target, prop, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

export async function pingDb() {
  await sql()`select 1`;
}
