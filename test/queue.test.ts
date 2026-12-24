import { resetVisits, seedKey } from "./key-fixture";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { db, rows } from "@/lib/db";
import { repeatRun, startRun } from "@/lib/runs";
import { claim, wrapUp } from "@/worker/crowd";
import { POST } from "@/app/api/runs/[id]/again/route";
import { comparison, pairSeats } from "@/lib/compare";
import * as ai from "@/lib/openai";
import { pastRuns, snapshot } from "@/lib/views";

beforeEach(async () => {
  await resetVisits();
  await seedKey();
});
afterAll(() => db().end());
const start = (crowd = 5) =>
  startRun("user_test", {
    url: "https://example.com",
    goal: "Look around",
    crowd,
    maySubmit: false,
  });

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
  const [after] = await rows<{ status: string; problem: string }>(
    "select status, problem from runs",
  );
  expect(after.status).toBe("stopped");
  expect(after.problem).toContain("limit");
});

const send = (id: string, site = "same-origin") =>
  POST(
    new Request("http://localhost/api/runs/" + id + "/again", {
      method: "POST",
      headers: { "sec-fetch-site": site },
      body: JSON.stringify({ maySubmit: true, crowd: 100 }),
    }),
    { params: Promise.resolve({ id }) },
  );

test("repeat rejects outside, invalid, missing, unfinished, private and incomplete runs", async () => {
  const run = await startRun("user_test", {
    url: "http://127.0.0.1/",
    goal: "Find fruit",
    crowd: 5,
    maySubmit: false,
  });
  expect((await send(run.id, "cross-site")).status).toBe(403);
  expect((await send("bad")).status).toBe(404);
  expect((await send(crypto.randomUUID())).status).toBe(404);
  expect((await send(run.id)).status).toBe(409);
  await db().query("update runs set status = 'done'");
  expect((await send(run.id)).status).toBe(400);
  await db().query("delete from visits where seat = 3");
  expect(await repeatRun("user_test", run.id)).toBeUndefined();
  expect(await rows("select id from runs")).toHaveLength(1);
  expect(await comparison("user_test", run.id)).toBeUndefined();
  expect(await comparison("user_test", "invalid")).toBeUndefined();
});

test("repeat copies the stored crowd, permission and limit with fresh visits, even for repeated names", async () => {
  const run = await startRun("user_test", {
    url: "https://8.8.8.8/",
    goal: "Find fruit",
    crowd: 100,
    maySubmit: true,
    budget: 9,
  });
  await db().query("update runs set status = 'done', cost = 2");
  await db().query(
    "update visits set status = 'left', persona = jsonb_set(persona, '{age}', '41') where seat = 1",
  );
  const next = await repeatRun("user_test", run.id);
  expect(next).toMatchObject({
    previous_id: run.id,
    url: run.url,
    goal: run.goal,
    crowd: 100,
    may_submit: true,
    budget: 9,
    cost: 0,
    status: "visiting",
  });
  const before = (await snapshot("user_test", run.id))!,
    after = (await snapshot("user_test", next.id))!;
  after.seats.reverse();
  const pairs = pairSeats(before, after)!;
  expect(pairs).toHaveLength(100);
  expect(
    pairs.every(
      (p) =>
        p.before.id !== p.after.id &&
        p.before.seat === p.after.seat &&
        p.after.status === "waiting",
    ),
  ).toBe(true);
  after.seats[0].persona.age++;
  expect(pairSeats(before, after)).toBeUndefined();
  expect(await comparison("user_test", next.id)).toBeUndefined();
  await db().query("delete from runs where id = $1", [run.id]);
  expect((await snapshot("user_test", next.id))?.run.previous_id).toBeNull();
});

test("a stubbed review links recorded evidence across runs and counts each changed seat once", async () => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:5612");
  const run = await startRun("user_test", {
    url: "http://127.0.0.1:5612/",
    goal: "Find fruit",
    crowd: 5,
    maySubmit: false,
  });
  const ask = vi.spyOn(ai, "ask");
  try {
    for (const previousRank of [null, 1]) {
      await db().query("update visits set status = 'left' where status = 'waiting'");
      if (previousRank)
        await db().query("update visits set status = 'reached' where seat = 1 and run_id <> $1", [
          run.id,
        ]);
      await db()
        .query(`insert into steps (visit_id,n,page,title,thought,patience,action,target,snag,snag_kind)
        select v.id,1,'/cart','Cart','Oops',2,'click','Checkout','Checkout is covered','blocked'
        from visits v join runs r on r.id = v.run_id where r.status = 'visiting' and v.seat = 2`);
      ask.mockResolvedValueOnce({
        cost: 0.01,
        answer: {
          issues: [
            {
              title: previousRank ? "Cannot pay" : "Overlay blocks checkout",
              why: "",
              fix: "",
              snags: ["s1", "s1", "s99"],
              previousRank: previousRank ?? 1e12,
            },
          ],
        },
      });
      await wrapUp();
      if (!previousRank) expect((await send(run.id)).status).toBe(201);
    }
    const [child] = await rows<{ id: string }>("select id from runs where previous_id = $1", [
      run.id,
    ]);
    const result = (await comparison("user_test", child.id))!;
    expect(result.before.issues[0].suggested_rank).toBeNull();
    expect(result.after.run).toMatchObject({ crowd: 5, may_submit: false });
    expect(result.changed).toHaveLength(1);
    expect(result.changed[0].after.seat).toBe(1);
    expect(result.groups.still).toHaveLength(1);
    expect(result.groups.still[0].after).toMatchObject({
      visitors: 1,
      suggested_rank: 1,
      evidence: [{ visit: result.after.seats[1].id, n: 1 }],
    });
    expect(result.after.issues[0].evidence[0]).toMatchObject({
      snag: "Checkout is covered",
      thought: "Oops",
      box: null,
    });
    expect(result.after.pages).toEqual([{ page: "/cart", visitors: 1 }]);
    expect((await pastRuns("user_test")).find((r) => r.id === child.id)).toMatchObject({
      gaveUp: 4,
      top: "Cannot pay",
    });
    expect(ask).toHaveBeenCalledTimes(2);
  } finally {
    ask.mockRestore();
    vi.unstubAllEnvs();
  }
});
