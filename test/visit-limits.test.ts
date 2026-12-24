import { visitMessage } from "@/lib/visitMessage";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as create } from "@/app/api/runs/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { POST as retry } from "@/app/api/runs/[id]/retry/route";
import { DELETE as remove } from "@/app/api/runs/[id]/route";
import { PUT } from "@/app/api/visit-limit/route";
import { dailyLimit, settingsUsage } from "@/lib/visitLimits";
import { db } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { seedKey } from "./key-fixture";

const owner = "user_test";
const input = {
  url: "http://127.0.0.1:4712/",
  goal: "Find fruit",
  crowd: 5,
  maySubmit: false,
  allowed: true,
};
const request = (body: unknown, method = "POST") =>
  new Request("http://localhost/api/runs", { method, body: JSON.stringify(body) });
const save = (cents: number) => PUT(request({ cents }, "PUT"));
const context = (id: string) => ({ params: Promise.resolve({ id }) });
let id: string, visit: string, issue: string;
const routes = {
  runs: () => create(request(input)),
  again: () => again(request({}), context(id)),
  retry: () => retry(request({ visit, issue, change: "hands" }), context(id)),
};
async function clear() {
  for (const table of ["runs", "deleted_visit_usage", "visit_limits", "api_keys"])
    await db().query(`delete from ${table} where owner_id=$1`, [owner]);
}
beforeEach(async () => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:4712");
  await clear();
  await seedKey(owner);
  id = (await startRun(owner, input)).id;
  await db().query("update runs set status='done' where id=$1", [id]);
  visit = (
    await db().query("update visits set status='left' where run_id=$1 and seat=4 returning id", [
      id,
    ])
  ).rows[0].id;
  issue = (
    await db().query(
      "insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped) values($1,1,'Add','Hidden','Show','/',$2,1,1) returning id",
      [id, JSON.stringify([{ visit, n: 1 }])],
    )
  ).rows[0].id;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await clear();
});

for (const [name, start] of Object.entries(routes)) {
  test(name + " admits just one simultaneous start and includes report generation", async () => {
    const answers = await Promise.all([start(), start()]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 429]);
    const { id } = await answers.find((r) => r.ok)!.json();
    await db().query(
      "update runs set status='reading',created_at=now()-interval '25 hours' where id=$1",
      [id],
    );
    expect(await (await start()).json()).toMatchObject({
      error: expect.stringContaining("one visit at a time"),
    });
  });
  test(name + " counts deleted starts and releases them after 24 hours", async () => {
    await db().query(
      "insert into runs(owner_id,url,goal,crowd,status) select $1,'site','goal',5,'stopped' from generate_series(1,9)",
      [owner],
    );
    const old = (
      await db().query("select id from runs where owner_id=$1 and status='stopped' limit 1", [
        owner,
      ])
    ).rows[0].id;
    expect((await remove(request({}, "DELETE"), context(old))).status).toBe(204);
    const denied = await start();
    expect(denied.status).toBe(429);
    const body = await denied.json();
    expect(body.error).toContain("10 visits");
    expect(body.error).not.toContain("GMT");
    expect(new Date(body.retryAt).toISOString()).toBe(body.retryAt);
    await db().query(
      "update deleted_visit_usage set created_at=now()-interval '24 hours' where owner_id=$1",
      [owner],
    );
    expect((await start()).status).toBe(201);
  });
  test(name + " reserves the whole budget and allows an exact fit", async () => {
    expect((await save(150)).status).toBe(204);
    await db().query("update runs set cost=0.51 where id=$1", [id]);
    const denied = await start();
    expect(denied.status).toBe(429);
    const body = await denied.json();
    expect(body.error).toContain("1.50 spending limit");
    expect(body.error).not.toContain("GMT");
    expect(new Date(body.retryAt).toISOString()).toBe(body.retryAt);
    await db().query("update runs set cost=0.50 where id=$1", [id]);
    expect((await start()).status).toBe(201);
  });
}
test("new, repeat and retry share one slot", async () => {
  const results = await Promise.all(Object.values(routes).map((start) => start()));
  expect(results.map((r) => r.status).sort()).toEqual([201, 429, 429]);
});
test("a personal limit can pause starts but cannot exceed the ceiling", async () => {
  expect(await dailyLimit(owner)).toBe(1500);
  for (const amount of [-1, 1.2, 1501]) expect((await save(amount)).status).toBe(400);
  expect((await save(0)).status).toBe(204);
  expect(await dailyLimit("another")).toBe(1500);
  expect((await (await routes.runs()).json()).error).toContain("Settings");
  expect((await save(1500)).status).toBe(204);
  await db().query(
    "insert into runs(owner_id,url,goal,crowd,status) values ($1,'site','goal',5,'done')",
    [owner],
  );
  expect((await create(request({ ...input, crowd: 100 }))).status).toBe(201);
});

test("deleted costs count until enough spending expires, even if a slot opens earlier", async () => {
  await save(150);
  await db().query(
    "insert into runs(owner_id,url,goal,crowd,status,created_at) select $1,'site','goal',5,'done',now()-interval '23 hours' from generate_series(1,9)",
    [owner],
  );
  await db().query(
    "update runs set cost=0.51, created_at=date_trunc('hour',now())-interval '6 hours' where id=$1",
    [id],
  );
  const expected = (
    await db().query("select created_at+interval '24 hours' as expires from runs where id=$1", [id])
  ).rows[0].expires;
  expect((await remove(request({}, "DELETE"), context(id))).status).toBe(204);
  const result = await routes.runs();
  expect(result.status).toBe(429);
  expect((await result.json()).retryAt).toBe(expected.toISOString());
});

test("another person's active visit does not take this slot", async () => {
  const other = await startRun("user_limits_other", input);
  try {
    expect((await routes.runs()).status).toBe(201);
  } finally {
    await db().query("delete from runs where id=$1", [other.id]);
  }
});

test("retry times use local calendar days across midnight and year boundaries", () => {
  const now = new Date(2026, 11, 31, 22);
  for (const [date, label] of [
    [new Date(2026, 11, 31, 23), "today"],
    [new Date(2027, 0, 1, 1), "tomorrow"],
  ] as const) {
    const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    expect(visitMessage({ error: "Too many visits.", retryAt: date.toISOString() }, now)).toBe(
      `Too many visits. Try again ${label} at ${time}.`,
    );
  }
  for (const retryAt of [undefined, "invalid"])
    expect(visitMessage({ error: "Too many visits.", retryAt }, now)).toBe("Too many visits.");
});

test("a queued visit holds only the unspent budget through reporting and releases it on completion", async () => {
  await save(150);
  await db().query("update runs set cost=0.50 where id=$1", [id]);
  expect(await settingsUsage(owner)).toMatchObject({ spent: 0.5, held: 0 });
  const response = await routes.runs();
  expect(response.status).toBe(201);
  const active = (await response.json()).id;
  expect(await settingsUsage(owner)).toMatchObject({ spent: 0.5, held: 1, spendingLimit: 1.5 });
  await db().query("update runs set cost=0.30 where id=$1", [active]);
  expect(await settingsUsage(owner)).toMatchObject({ spent: 0.8, held: 0.7 });
  expect((await routes.runs()).status).toBe(429);
  await db().query("update runs set status='reading',cost=0.90 where id=$1", [active]);
  expect(await settingsUsage(owner)).toMatchObject({ spent: 1.4, held: 0.1 });
  await db().query("update runs set cost=1.05 where id=$1", [active]);
  expect(await settingsUsage(owner)).toMatchObject({ spent: 1.55, held: 0 });
  await db().query("update runs set status='done' where id=$1", [active]);
  expect((await remove(request({}, "DELETE"), context(active))).status).toBe(204);
  expect(await settingsUsage(owner)).toMatchObject({
    spent: 1.55,
    held: 0,
    month: { visits: 2, visitors: 10, cost: 1.55 },
  });
  expect((await routes.runs()).status).toBe(429);
});

test("monthly usage keeps deleted starts through the UTC month and excludes previous months", async () => {
  await db().query(
    `insert into deleted_visit_usage(owner_id,created_at,cost,crowd,finished)
 values ($1,date_trunc('month',now(),'UTC'),0.2,25,false),
 ($1,date_trunc('month',now(),'UTC')-interval '2 days',0.3,100,false),
 ($1,date_trunc('month',now(),'UTC')-interval '2 days',0.7,5,true)`,
    [owner],
  );
  await save(0);
  expect((await routes.runs()).status).toBe(429);
  expect((await settingsUsage(owner)).month).toEqual({ visits: 2, visitors: 30, cost: 0.2 });
  const kept = await db().query(
    "select crowd from deleted_visit_usage where owner_id=$1 order by crowd",
    [owner],
  );
  expect(kept.rows).toEqual([{ crowd: 5 }, { crowd: 25 }]);
});
