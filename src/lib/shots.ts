import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isId } from "./http";

const folder = (runId: string) => path.join(process.cwd(), "data", "runs", runId);
export const shotPath = (runId: string, visitId: string, n: number) =>
  path.join(folder(runId), visitId, `${n}.jpg`);

export async function saveShot(runId: string, visitId: string, n: number, image: Buffer) {
  const file = shotPath(runId, visitId, n);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, image);
}

export async function dropShots(runId: string) {
  if (!isId(runId)) throw new Error("That is not a visit's screenshot folder");
  await rm(folder(runId), { recursive: true, force: true });
}
