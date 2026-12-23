import pg from "pg";
import { databaseUrl } from "./db";

type Ear = (runId: string) => void;
const box = globalThis as unknown as { fhuEars?: Set<Ear>; fhuLine?: Promise<void> };
const ears = (box.fhuEars ??= new Set());

async function connect() {
  const client = new pg.Client({ connectionString: databaseUrl() });
  client.on("notification", (note) => ears.forEach((ear) => ear(note.payload ?? "")));
  client.on("error", () => { box.fhuLine = undefined; void client.end().catch(() => {}); setTimeout(() => { if (ears.size) void open().catch(() => {}); }, 1000); });
  await client.connect();
  await client.query("listen runs");
  ears.forEach((ear) => ear(""));
}
const open = () => (box.fhuLine ??= connect().catch((error) => { box.fhuLine = undefined;
  setTimeout(() => { if (ears.size) void open().catch(() => {}); }, 1000).unref();
  throw error; }));

export async function listen(ear: Ear) {
  ears.add(ear);
  await open().catch(() => {});
  return () => ears.delete(ear);
}
