import pg from "pg";
import { databaseUrl, remoteDatabase } from "./hosted";

pg.types.setTypeParser(1700, Number);

const box = globalThis as unknown as { fhuPool?: pg.Pool };

export function connectionString(direct = false) {
  if (!remoteDatabase()) return databaseUrl();
  const url = new URL(databaseUrl());
  url.searchParams.set("sslmode", "verify-full");
  url.searchParams.delete("uselibpqcompat");
  if (direct) url.hostname = url.hostname.replace("-pooler.", ".");
  return url.href;
}

function open() {
  const pool = new pg.Pool({
    connectionString: connectionString(),
    max: process.env.VERCEL ? 4 : 12,
  });
  pool.on("error", () => console.error("An idle database connection closed."));
  return pool;
}

export const db = () => (box.fhuPool ??= open());

export async function rows<T>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await db().query(text, values)).rows as T[];
}

export const tell = (runId: string) => db().query("select pg_notify('runs', $1)", [runId]);
