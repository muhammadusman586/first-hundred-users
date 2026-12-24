import { GET } from "@/app/api/export/route";
import { POST } from "@/app/api/key/check/route";
import { seedKey } from "./key-fixture";
import { startRun } from "@/lib/runs";
import { DELETE } from "@/app/api/runs/finished/route";
import { settingsUsage } from "@/lib/visitLimits";
import { auth } from "@clerk/nextjs/server";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { PUT } from "@/app/api/settings/route";
import { closeAccount } from "@/lib/closed";
import { db, rows } from "@/lib/db";
import { finishedVisits, preferences } from "@/lib/settings";

const owner = "user_Rune",
  other = "user_OtherRune";
const login = (userId: string | null) =>
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const put = (input: unknown) =>
  PUT(
    new Request("http://localhost/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );

async function clean() {
  for (const table of [
    "api_keys",
    "runs",
    "preferences",
    "closed_accounts",
    "deleted_visit_usage",
    "visit_limits",
    "release_checks",
  ])
    await db().query(`delete from ${table} where owner_id=any($1)`, [[owner, other]]);
}
beforeEach(async () => {
  login(owner);
  await clean();
});
afterAll(async () => {
  await clean();
  await db().end();
});

test("preferences validate partial updates, isolate owners and cap only when read", async () => {
  expect(await preferences(owner)).toEqual({ crowd: 5, shotDays: 14 });
  for (const input of [
    {},
    { owner, shotDays: 1 },
    { crowd: 1 },
    { crowd: "5" },
    { shotDays: 15 },
    { shotDays: 2 },
    null,
  ])
    expect((await put(input)).status).toBe(400);
  expect(await (await put({ crowd: 100, shotDays: 7 })).json()).toEqual({ crowd: 10, shotDays: 7 });
  await put({ shotDays: 1 });
  expect(await preferences(other)).toEqual({ crowd: 5, shotDays: 14 });
  await db().query(
    "insert into runs(owner_id,url,goal,crowd,status) select $1,'/','Find',5,'done' from generate_series(1,2)",
    [owner],
  );
  expect(await preferences(owner)).toEqual({ crowd: 100, shotDays: 1 });
  await closeAccount(owner);
  expect((await put({ crowd: 10 })).status).toBe(403);
  expect(await rows("select 1 from preferences where owner_id=$1", [owner])).toEqual([]);
});

test("simultaneous clears preserve usage, active visits, release checks and other owners", async () => {
  await db().query(
    "insert into runs(owner_id,url,goal,crowd,status,cost) select $1,'/','Find',5,status,0.25 from unnest(array['done','stopped','failed','reading','visiting']) status",
    [owner],
  );
  await db().query(
    "insert into runs(owner_id,url,goal,crowd,status,cost) values($1,'/','Find',5,'done',1)",
    [other],
  );
  await db().query(
    "insert into release_checks(owner_id,url,goal,crowd,may_submit,budget,personas) values($1,'/','Find',1,false,1,'[{}]')",
    [owner],
  );
  await db().query("insert into visit_limits values($1,250)", [owner]);
  const before = await settingsUsage(owner);
  expect(before).toMatchObject({
    starts: 5,
    startLimit: 10,
    spent: 1.25,
    held: 3.5,
    spendingLimit: 2.5,
    month: { visits: 5, visitors: 25, cost: 1.25 },
  });
  expect(before.nextBudgetAt).toBeInstanceOf(Date);
  expect(before.nextStartAt).toEqual(before.nextBudgetAt);
  expect(await finishedVisits(owner)).toEqual({ visits: 3, olderThan: { 1: 0, 7: 0 } });
  const clear = async () =>
    (
      await (
        await DELETE(new Request("http://localhost/api/runs/finished", { method: "DELETE" }))
      ).json()
    ).deleted;
  expect((await Promise.all([clear(), clear()])).sort()).toEqual([0, 3]);
  expect(await finishedVisits(owner)).toEqual({ visits: 0, olderThan: { 1: 0, 7: 0 } });
  expect(await settingsUsage(owner)).toEqual(before);
  expect(await rows("select status from runs where owner_id=$1 order by status", [owner])).toEqual([
    { status: "reading" },
    { status: "visiting" },
  ]);
  expect(await rows("select id from release_checks where owner_id=$1", [owner])).toHaveLength(1);
  expect((await settingsUsage(other)).month.visits).toBe(1);
});

test("settings actions require sign-in and same-origin requests", async () => {
  for (const action of [GET, POST, PUT, DELETE]) {
    login(null);
    expect((await action(new Request("http://localhost/"))).status).toBe(401);
    login(owner);
    expect(
      (
        await action(
          new Request("http://localhost/", { headers: { origin: "https://outside.example" } }),
        )
      ).status,
    ).toBe(403);
  }
});

test("export spans batches and excludes keys, worker state, screenshots and other accounts", async () => {
  await seedKey(owner);
  await put({ shotDays: 7 });
  for (const user of [other, owner]) {
    const run = await startRun(user, {
      url: "https://example.com",
      goal: user,
      crowd: 100,
      maySubmit: false,
    });
    await db().query(
      "insert into steps(visit_id,n,page,title,thought,patience,action) select id,1,'/', $2,'Looking',3,'click' from visits where run_id=$1",
      [run.id, user],
    );
    await db().query(
      "insert into shots(visit_id,n,image) select id,1,'sample' from visits where run_id=$1",
      [run.id],
    );
    await db().query(
      "insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped,review) values($1,1,$2,'Hidden','Show','/','[]',1,1,'confirmed')",
      [run.id, user],
    );
    await db().query(
      "insert into release_checks(owner_id,url,goal,crowd,may_submit,budget,personas) values($1,'/',$1,1,false,1,'[{}]')",
      [user],
    );
  }
  const response = await GET(new Request("http://localhost/api/export?owner=" + other));
  expect(response.headers.get("content-disposition")).toContain("attachment");
  const data = await response.json();
  expect(data.preferences.shotDays).toBe(7);
  expect(data.screenshots).toContain("excluded");
  expect(data.visits).toHaveLength(1);
  expect(data.visitors).toHaveLength(100);
  expect(data.steps).toHaveLength(100);
  expect(data.problems).toMatchObject([{ review: "confirmed" }]);
  expect(data.releaseChecks).toHaveLength(1);
  expect(JSON.stringify(data)).not.toMatch(
    /user_OtherRune|lease_until|attempts|worker|encrypted_value|last4|synthetic-test|"image"/,
  );
  login(other);
  expect(
    (await POST(new Request("http://localhost/api/key/check?owner=" + owner, { method: "POST" })))
      .status,
  ).toBe(400);
  expect(await rows("select check_started_at from api_keys where owner_id=$1", [owner])).toEqual([
    { check_started_at: null },
  ]);
});
