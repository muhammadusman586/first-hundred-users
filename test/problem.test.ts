import { afterAll, beforeEach, expect, test } from "vitest";
import { GET } from "@/app/api/runs/[id]/report/route";
import { db, rows } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { snapshot } from "@/lib/views";

beforeEach(async () => { await db().query("delete from runs"); });
afterAll(() => db().end());

async function example() {
  const run = await startRun({ url: "http://127.0.0.1:3181/", goal: "Order fruit", crowd: 5, maySubmit: false });
  await db().query("update runs set status='done' where id=$1", [run.id]);
  await db().query("update visits set status='left' where run_id=$1", [run.id]);
  await db().query(`insert into steps (visit_id,n,page,title,thought,patience,action,target,snag)
    select id,1,'/','Home','Oops',2,'click','Add','Cannot reach Add' from visits where run_id=$1 and seat in (3,4)`, [run.id]);
  await db().query(`insert into issues (run_id, rank, title, why, fix, page, evidence, visitors, stopped)
    select $1,1,'Add is blocked',$2,'Use a button','/',jsonb_agg(jsonb_build_object('visit',id,'n',1)),2,2 from visits where run_id=$1 and seat in (3,4)`,
    [run.id, "Oops```\n# [click](https://bad.invalid) <img src=x>"]);
  return (await snapshot(run.id))!;
}

test("local Markdown quotes untrusted content and links only to an affected replay", async () => {
  const { run, seats, issues } = await example();
  const report = (seat: number) => GET(new Request(`http://localhost:3051/api/runs/${run.id}/report?issue=${issues[0].id}&visit=${seats[seat].id}`), { params: Promise.resolve({ id: run.id }) });
  expect((await report(0)).status).toBe(404);
  const text = await (await report(3)).text();
  expect(text).toContain("`Oopsˋˋˋ # [click](https://bad.invalid) <img src=x>`");
  expect(text).toContain("keyboard only");
  expect(text).toContain("weak eyesight");
  expect(text).toContain("2. `click Add`");
  expect(text).toContain("Use a button");
  expect(text).toContain(`http://localhost:3051/run/${run.id}/visitor/${seats[3].id}?step=1&issue=1`);
});
