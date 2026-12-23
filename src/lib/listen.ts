import pg from "pg";
import { connectionString } from "./db";

type Ear = (runId: string) => void;
const box = globalThis as unknown as { fhuEars?: Set<Ear>; fhuLine?: Promise<void> };
const ears = (box.fhuEars ??= new Set());

function reconnect() {
  box.fhuLine = undefined;
  setTimeout(() => {
    if (ears.size) void open().catch(() => {});
  }, 1000).unref();
}

async function connect() {
  const client = new pg.Client({ connectionString: connectionString(true) });
  client.on("notification", (note) => ears.forEach((ear) => ear(note.payload ?? "")));
  client.once("error", () => {
    void client.end().catch(() => {});
    reconnect();
  });
  try {
    await client.connect();
    await client.query("listen runs");
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }
  ears.forEach((ear) => ear(""));
}

const open = () => (box.fhuLine ??= connect().catch(reconnect));

export async function listen(ear: Ear) {
  ears.add(ear);
  await open().catch(() => {});
  return () => ears.delete(ear);
}
