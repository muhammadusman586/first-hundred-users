import { afterAll, beforeEach, expect, test } from "vitest";
import { db, rows } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { claim, wrapUp } from "@/worker/crowd";

beforeEach(async () => { await db().query("delete from runs"); });
afterAll(() => db().end());
const start = (crowd = 5) => startRun({ url: "https://example.com", goal: "Look around", crowd, maySubmit: false });

test("two workers never get the same visitor", async () => {
  await start(10);
  const jobs = await Promise.all(Array.from({ length: 14 }, claim));
  const ids = jobs.filter(Boolean).map((j) => j!.id);
  expect(ids).toHaveLength(10);
  expect(new Set(ids).size).toBe(10);
});

test("a visitor lost in a crash is picked up again, three times at most", async () => {
  await start(1);
  for (let i = 1; i <= 3; i++) {
    expect((await claim())?.attempts).toBe(i);
    expect(await claim()).toBeUndefined();
    await db().query("update visits set lease_until = now() - interval '1 second'");
  }
  expect(await claim()).toBeUndefined();
  await wrapUp();
  expect(await rows("select status from visits")).toEqual([{ status: "failed" }]);
  expect(await rows("select status from runs")).toEqual([{ status: "failed" }]);
});

test("nobody new goes in once the money is spent", async () => {
  const run = await start();
  await db().query("update runs set cost = budget where id = $1", [run.id]);
  expect(await claim()).toBeUndefined();
  await wrapUp();
  const [after] = await rows<{ status: string; problem: string }>("select status, problem from runs");
  expect(after.status).toBe("stopped");
  expect(after.problem).toContain("limit");
});
