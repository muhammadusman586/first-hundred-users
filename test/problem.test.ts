import { seedKey } from "./key-fixture";
import { afterAll, beforeEach, expect, test } from "vitest";
import { POST } from "@/app/api/runs/[id]/retry/route";
import { firstDifference, options, without } from "@/lib/limits";
import { makeCrowd } from "@/lib/personas";
import { describe } from "@/lib/visit";
import { GET } from "@/app/api/runs/[id]/report/route";
import { db, rows } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { snapshot } from "@/lib/views";

beforeEach(async () => {
  await db().query("delete from runs");
  await seedKey();
});
afterAll(() => db().end());

async function example() {
  const run = await startRun("user_test", {
    url: "http://127.0.0.1:3181/",
    goal: "Order fruit",
    crowd: 5,
    maySubmit: false,
  });
  await db().query("update runs set status='done' where id=$1", [run.id]);
  await db().query("update visits set status='left' where run_id=$1", [run.id]);
  await db().query(
    `insert into steps (visit_id,n,page,title,thought,patience,action,target,snag)
    select id,1,'/','Home','Oops',2,'click','Add','Cannot reach Add' from visits where run_id=$1 and seat in (3,4)`,
    [run.id],
  );
  await db().query(
    `insert into issues (run_id, rank, title, why, fix, page, evidence, visitors, stopped)
    select $1,1,'Add is blocked',$2,'Use a button','/',jsonb_agg(jsonb_build_object('visit',id,'n',1)),2,2 from visits where run_id=$1 and seat in (3,4)`,
    [run.id, "Oops```\n# [click](https://bad.invalid) <img src=x>"],
  );
  return (await snapshot("user_test", run.id))!;
}

test("local Markdown quotes untrusted content and links only to an affected replay", async () => {
  const { run, seats, issues } = await example();
  const report = (seat: number) =>
    GET(
      new Request(
        `http://localhost:3051/api/runs/${run.id}/report?issue=${issues[0].id}&visit=${seats[seat].id}`,
      ),
      { params: Promise.resolve({ id: run.id }) },
    );
  expect((await report(0)).status).toBe(404);
  const text = await (await report(3)).text();
  expect(text).toContain("`Oopsˋˋˋ # [click](https://bad.invalid) <img src=x>`");
  expect(text).toContain("keyboard only");
  expect(text).toContain("weak eyesight");
  expect(text).toContain("2. `click Add`");
  expect(text).toContain("Use a button");
  expect(text).toContain(
    `http://localhost:3051/run/${run.id}/visitor/${seats[3].id}?step=1&issue=1`,
  );
});

test("only real browser constraints change and prompt descriptions stay consistent", () => {
  const crowd = makeCrowd(7);
  expect(options(crowd[0])).toEqual([]);
  expect(options(crowd[4])).toEqual([]);
  expect(options(crowd[6])).toEqual(["sight", "line"]);
  expect(without(crowd[6], "line")).toEqual({ ...crowd[6], line: "fast" });
  expect(describe(without(crowd[3], "hands"))).not.toMatch(/keyboard|wrist/);
  expect(describe(without(crowd[1], "line"))).not.toMatch(/weak signal|slow/);
  expect(describe(without(crowd[2], "sight"))).not.toMatch(/glasses|weak/);
});

test("retries require matching evidence, preserve narrower budgets and survive source deletion", async () => {
  process.env.PRACTICE_HOSTS = "127.0.0.1:3181";
  const { run, seats, issues } = await example();
  const retry = (index: number, change: string, extra = {}) =>
    POST(
      new Request("http://localhost:3051", {
        method: "POST",
        body: JSON.stringify({ issue: issues[0].id, visit: seats[index].id, change, ...extra }),
      }),
      { params: Promise.resolve({ id: run.id }) },
    );
  expect((await retry(1, "line")).status).toBe(409);
  expect((await retry(3, "line")).status).toBe(409);
  expect((await retry(3, "hands", { maySubmit: true })).status).toBe(400);
  await db().query("update runs set budget=0.5, may_submit=true where id=$1", [run.id]);
  await db().query("delete from api_keys where owner_id = $1", ["user_test"]);
  expect((await retry(2, "sight")).status).toBe(409);
  await seedKey();
  const response = await retry(2, "sight");
  expect(response.status).toBe(201);
  const { id } = await response.json();
  const next = (await snapshot("user_test", id))!;
  expect(next.run).toMatchObject({
    budget: 0.5,
    may_submit: true,
    source_visit: seats[2].id,
    source_issue: issues[0].id,
  });
  expect(next.seats[0].persona).toEqual({ ...seats[2].persona, sight: "sharp" });
  await db().query("update runs set status='stopped' where id=$1", [id]);
  const pair = (await snapshot("user_test", id))!.pair!;
  expect(firstDifference(pair.before, pair.before)).toBeNull();
  expect(firstDifference(pair.before, [])).toBe(1);
  expect(firstDifference(pair.before, [{ ...pair.before[0], result: "Nothing changed" }])).toBe(1);
  await db().query("delete from runs where id=$1", [run.id]);
  expect((await snapshot("user_test", id))!.pair).toBeUndefined();
  expect(await rows("select id from runs")).toEqual([{ id }]);
});
