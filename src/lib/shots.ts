import { lstat, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";
import { db, rows } from "./db";
import { isId } from "./http";

const folder = (runId: string) => path.join(process.cwd(), "data", "runs", runId);
export const shotPath = (runId: string, visitId: string, n: number) =>
  path.join(folder(runId), visitId, `${n}.jpg`);

export const saveShot = (
  visitId: string,
  n: number,
  image: Buffer,
  to: Pick<pg.PoolClient, "query"> = db(),
) =>
  to.query(
    "insert into shots (visit_id, n, image) values ($1, $2, $3) on conflict (visit_id, n) do update set image = excluded.image",
    [visitId, n, image],
  );

export async function readShot(runId: string, visitId: string, n: number) {
  const [saved] = await rows<{ image: Buffer }>(
    "select image from shots where visit_id = $1 and n = $2",
    [visitId, n],
  );
  return saved?.image ?? (await readFile(shotPath(runId, visitId, n)).catch(() => null));
}

export async function hasLocalShots(runId: string) {
  if (!isId(runId)) return false;
  const dir = folder(runId);
  try {
    if (!(await lstat(dir)).isDirectory()) return false;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !isId(entry.name)) continue;
      const files = await readdir(path.join(dir, entry.name), { withFileTypes: true });
      if (files.some((file) => file.isFile() && /^\d+\.jpg$/.test(file.name))) return true;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return false;
}

export async function dropShots(runId: string) {
  if (!isId(runId)) throw new Error("That is not a visit's screenshot folder");
  await db().query(
    "delete from shots where visit_id in (select id from visits where run_id = $1)",
    [runId],
  );
  await rm(folder(runId), { recursive: true, force: true });
}
