import { resetVisits, seedKey } from "./key-fixture";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { GET as shot } from "@/app/api/shots/[visit]/[n]/route";
import { POST as retry } from "@/app/api/runs/[id]/retry/route";
import { Replay } from "@/components/Replay";
import { db, rows } from "@/lib/db";
import { finishedVisits, updatePreferences } from "@/lib/settings";
import { options } from "@/lib/limits";
import { repeatRun, startRun } from "@/lib/runs";
import { dropShots, saveShot, shotPath } from "@/lib/shots";
import { replay, snapshot } from "@/lib/views";
import { expireShots } from "@/worker/expire";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const owner = "user_test";
const made = new Set<string>();
const folder = (id: string) => path.join(process.cwd(), "data", "runs", id);
async function onDisk(id: string, visit: string, text: string) {
  await mkdir(path.join(folder(id), visit), { recursive: true });
  await writeFile(shotPath(id, visit, 1), text);
}
const saved = async (visit: string) =>
  (await rows("select 1 from shots where visit_id = $1", [visit])).length;

async function finished(age: string, status = "done") {
  const { id } = await startRun(owner, {
    url: "http://127.0.0.1:4712/",
    goal: "Order fruit",
    crowd: 5,
    maySubmit: false,
  });
  made.add(id);
  await db().query(
    "update runs set status = $2, created_at = now() - $3::interval, finished_at = now() - $3::interval where id = $1",
    [id, status, age],
  );
  await db().query("update visits set status = 'left', ending = 'Stuck' where run_id = $1", [id]);
  const seat = (await snapshot(owner, id))!.seats.find((s) => options(s.persona).length)!;
  await db().query(
    "insert into steps (visit_id, n, page, title, thought, patience, action) values ($1, 1, '/', 'Shop', 'Where is the price?', 3, 'click')",
    [seat.id],
  );
  await saveShot(seat.id, 1, Buffer.from("picture"));
  await onDisk(id, seat.id, "earlier picture");
  return { id, seat, visit: seat.id, file: shotPath(id, seat.id, 1) };
}
const marks = async (id: string) =>
  (
    await rows<{ shots_expire: boolean; shots_deleted_at: Date | null }>(
      "select shots_expire, shots_deleted_at from runs where id = $1",
      [id],
    )
  )[0];
const open = (visit: string) =>
  shot(new Request(`http://localhost/api/shots/${visit}/1`), {
    params: Promise.resolve({ visit, n: "1" }),
  });

beforeEach(async () => {
  await seedKey(owner);
  await resetVisits();
});
afterAll(async () => {
  await Promise.all([...made].map((id) => rm(folder(id), { recursive: true, force: true })));
  await db().query("delete from runs");
  await db().end();
});

test("visits from before this change are never cleaned up, however old", async () => {
  const [old] = await rows<{ id: string }>(
    "insert into runs (url, goal, crowd, owner_id, status, created_at, finished_at) values ('http://127.0.0.1/', 'Look', 1, $1, 'done', now() - interval '3 years', now() - interval '3 years') returning id",
    [owner],
  );
  made.add(old.id);
  await onDisk(old.id, old.id, "old");
  await db().query(await readFile("db/schema.sql", "utf8"));
  await expireShots();
  expect(await readFile(shotPath(old.id, old.id, 1), "utf8")).toBe("old");
  expect(await marks(old.id)).toEqual({ shots_expire: false, shots_deleted_at: null });
});

test("adding the columns leaves every existing visit unmarked", async () => {
  const client = await db().connect();
  try {
    await client.query("begin");
    await client.query("alter table runs drop column shots_expire, drop column shots_deleted_at");
    await client.query(
      "insert into runs (url, goal, crowd) values ('http://127.0.0.1/', 'Look', 1)",
    );
    await client.query(await readFile("db/schema.sql", "utf8"));
    const { rows: found } = await client.query("select shots_expire, shots_deleted_at from runs");
    expect(found).toEqual([{ shots_expire: false, shots_deleted_at: null }]);
  } finally {
    await client.query("rollback");
    client.release();
  }
});

test("every way of starting a visit marks it, even from an old one", async () => {
  const first = await finished("1 day");
  expect((await marks(first.id)).shots_expire).toBe(true);
  await db().query("update runs set shots_expire = false where id = $1", [first.id]);
  const again = await repeatRun(owner, first.id);
  expect((await marks(again.id)).shots_expire).toBe(true);
  await db().query("update runs set status = 'done', finished_at = now() where id = $1", [
    again.id,
  ]);
  const [issue] = await rows<{ id: string }>(
    "insert into issues (run_id, rank, title, why, fix, page, evidence, visitors, stopped) values ($1, 1, 'Hidden', 'Hidden', 'Show it', '/', $2, 1, 1) returning id",
    [first.id, JSON.stringify([{ visit: first.visit, n: 1 }])],
  );
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:4712");
  const response = await retry(
    new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify({
        issue: issue.id,
        visit: first.visit,
        change: options(first.seat.persona)[0],
      }),
    }),
    { params: Promise.resolve({ id: first.id }) },
  );
  vi.unstubAllEnvs();
  expect(response.status).toBe(201);
  expect((await marks((await response.json()).id)).shots_expire).toBe(true);
  expect((await marks(first.id)).shots_expire).toBe(false);
});

test("pictures go after 14 days and the written results stay", async () => {
  const due = await finished("14 days 1 minute");
  const early = await finished("13 days 23 hours");
  const busy = await finished("30 days", "visiting");
  await expireShots();
  expect(existsSync(folder(due.id))).toBe(false);
  expect(existsSync(early.file)).toBe(true);
  expect(existsSync(busy.file)).toBe(true);
  expect(await Promise.all([due, early, busy].map((run) => saved(run.visit)))).toEqual([0, 1, 1]);
  expect((await marks(early.id)).shots_deleted_at).toBeNull();
  const kept = await replay(owner, due.id, due.visit);
  expect(kept?.visit).toMatchObject({ ending: "Stuck", shots_gone: true });
  expect(kept?.steps[0].thought).toBe("Where is the price?");
  expect((await snapshot(owner, due.id))?.seats.every((s) => s.shots_gone)).toBe(true);
  expect((await snapshot(owner, early.id))?.seats.some((s) => s.shots_gone)).toBe(false);
});

test("running twice, or with pictures already gone, is safe", async () => {
  const [due, missing] = [await finished("20 days"), await finished("20 days")];
  await dropShots(missing.id);
  await Promise.all([expireShots(), expireShots()]);
  const first = await marks(due.id);
  expect(first.shots_deleted_at).toBeTruthy();
  expect((await marks(missing.id)).shots_deleted_at).toBeTruthy();
  await expireShots();
  expect(await marks(due.id)).toEqual(first);
});

test("nothing outside the screenshots folder can be deleted", async () => {
  const outside = await mkdtemp(path.join(tmpdir(), "fhu-expire-"));
  await writeFile(path.join(outside, "keep.txt"), "keep");
  try {
    for (const id of ["", ".", "..", "../..", outside, `../${path.basename(outside)}`])
      await expect(dropShots(id)).rejects.toThrow("not a visit's screenshot folder");
    const due = await finished("20 days");
    await rm(folder(due.id), { recursive: true });
    await symlink(outside, folder(due.id));
    const inner = await finished("20 days");
    await symlink(outside, path.join(folder(inner.id), "link"));
    await expireShots();
    expect(existsSync(folder(due.id))).toBe(false);
    expect(existsSync(folder(inner.id))).toBe(false);
    expect(await readFile(path.join(outside, "keep.txt"), "utf8")).toBe("keep");
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});

test("a deleted picture explains itself, in the link and in the replay", async () => {
  const due = await finished("20 days");
  const show = async () => {
    const { visit, steps } = (await replay(owner, due.id, due.visit))!;
    return renderToStaticMarkup(
      createElement(Replay, { runId: due.id, host: "shop", visit, steps, start: 1 }),
    );
  };
  expect((await open(due.visit)).status).toBe(200);
  expect(await show()).toContain(`src="/api/shots/${due.visit}/1"`);
  await expireShots();
  const gone = await open(due.visit);
  expect(gone.status).toBe(410);
  expect((await gone.json()).error).toContain("14 days");
  const html = await show();
  expect(html).toContain("Screenshot deleted");
  expect(html).toContain("Where is the price?");
  expect(html).not.toContain("/api/shots/");
});

test("one folder that cannot be deleted does not stop the others", async () => {
  const [stuck, fine] = [await finished("20 days"), await finished("20 days")];
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  await chmod(path.dirname(stuck.file), 0o500);
  try {
    await expireShots();
    expect((await marks(stuck.id)).shots_deleted_at).toBeNull();
    expect((await marks(fine.id)).shots_deleted_at).toBeTruthy();
    expect(error).toHaveBeenCalledOnce();
  } finally {
    await chmod(path.dirname(stuck.file), 0o700);
    error.mockRestore();
  }
  await expireShots();
  expect(existsSync(stuck.file)).toBe(false);
});

test("the current retention applies to eligible finished visits and records the choice at cleanup", async () => {
  const due = await finished("2 days");
  const other = await finished("2 days");
  await db().query("update runs set owner_id='user_OtherShot' where id=$1", [other.id]);
  await db().query("insert into preferences(owner_id,shot_days) values ($1,1)", [owner]);
  try {
    await expireShots();
    expect(await saved(due.visit)).toBe(0);
    expect(await saved(other.visit)).toBe(1);
  } finally {
    await db().query("delete from preferences where owner_id=$1", [owner]);
  }
  expect((await (await open(due.visit)).json()).error).toContain("1 day.");
});

test("the preview counts eligible visits with pictures once and longer retention cannot restore them", async () => {
  const recent = await finished("23 hours");
  const day = await finished("1 day", "stopped");
  const week = await finished("7 days", "failed");
  const gone = await finished("15 days");
  const missing = await finished("8 days");
  const legacy = await finished("8 days");
  const other = await finished("8 days");
  await finished("8 days", "visiting");
  await finished("8 days", "reading");
  await db().query("update runs set owner_id='user_OtherShot' where id=$1", [other.id]);
  await db().query("update runs set shots_expire=false where id=$1", [legacy.id]);
  await dropShots(missing.id);
  await db().query("delete from shots where visit_id=$1", [week.visit]);
  await rm(day.file);
  await saveShot(day.visit, 2, Buffer.from("second"));
  await expireShots();
  expect(await saved(gone.visit)).toBe(0);
  expect(await finishedVisits(owner)).toEqual({ visits: 6, olderThan: { 1: 2, 7: 1 } });
  try {
    await updatePreferences(owner, { shotDays: 7 });
    await expireShots();
    expect(existsSync(week.file)).toBe(false);
    expect(await finishedVisits(owner)).toEqual({ visits: 6, olderThan: { 1: 1, 7: 0 } });
    await updatePreferences(owner, { shotDays: 1 });
    await expireShots();
    expect(await saved(day.visit)).toBe(0);
    await updatePreferences(owner, { shotDays: 14 });
    await expireShots();
    expect(await finishedVisits(owner)).toEqual({ visits: 6, olderThan: { 1: 0, 7: 0 } });
    expect((await open(day.visit)).status).toBe(410);
    expect((await (await open(week.visit)).json()).error).toContain("7 days");
    expect(await saved(recent.visit)).toBe(1);
    expect(await saved(legacy.visit)).toBe(1);
    expect(await saved(other.visit)).toBe(1);
  } finally {
    await db().query("delete from preferences where owner_id=$1", [owner]);
  }
});
