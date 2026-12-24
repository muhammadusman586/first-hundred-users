import { afterAll, expect, test } from "vitest";
import { GET } from "@/app/api/runs/[id]/report/route";
import { comparison } from "@/lib/compare";
import { db } from "@/lib/db";
import { repeatRun, startRun } from "@/lib/runs";
import { resetVisits } from "./key-fixture";

afterAll(async () => {
  await resetVisits();
  await db().end();
});

test("a change from ready to completed appears even when both visits met the goal", async () => {
  await resetVisits();
  const owner = "user_test";
  const first = await startRun(owner, {
    url: "https://example.org",
    goal: "Request a trial",
    crowd: 3,
    maySubmit: false,
  });
  await db().query("update runs set status='done' where id=$1", [first.id]);
  const second = await repeatRun(owner, first.id);
  await db().query("update runs set status='done' where id=$1", [second.id]);
  await db().query(
    "update visits set status='reached', goal_outcome=case when seat=3 then null when seat=1 and run_id=$1 then 'ready' else 'completed' end where run_id in ($1,$2)",
    [first.id, second.id],
  );
  const result = await comparison(owner, second.id);
  expect(result?.changed).toMatchObject([
    { before: { seat: 1, goal_outcome: "ready" }, after: { seat: 1, goal_outcome: "completed" } },
  ]);
  const evidence = result!.before.seats.map((s) => ({ visit: s.id, n: 1 }));
  await db().query(
    "insert into steps (visit_id,n,page,title,thought,patience,action) values ($1,1,'/','Trial','Try it',3,'click')",
    [evidence[0].visit],
  );
  const issue = await db().query(
    "insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped) values ($1,1,'Trial hidden','Hard to find','Move it','/',$2,3,0) returning id",
    [first.id, JSON.stringify(evidence)],
  );
  const request = new Request(
    `http://localhost/api/runs/${first.id}/report?issue=${issue.rows[0].id}&visit=${evidence[0].visit}`,
  );
  const response = await GET(request, { params: Promise.resolve({ id: first.id }) });
  const report = await response.text();
  expect(report).toContain("— Ready to send");
  expect(report).toContain("— Completed");
  expect(report).toContain("— Got there");
});
