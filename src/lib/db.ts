import pg from "pg";

pg.types.setTypeParser(1700, Number);

const box = globalThis as unknown as { fhuPool?: pg.Pool };

export const databaseUrl = () =>
  process.env.DATABASE_URL ?? "postgres://localhost:5432/first_hundred_users";
export const db = () => (box.fhuPool ??= new pg.Pool({ connectionString: databaseUrl(), max: 12 }));

export async function rows<T>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await db().query(text, values)).rows as T[];
}

export const tell = (runId: string) => db().query("select pg_notify('runs', $1)", [runId]);
