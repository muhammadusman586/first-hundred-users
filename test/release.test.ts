import { auth } from "@clerk/nextjs/server";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { POST, DELETE } from "@/app/api/release-checks/[id]/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { DELETE as erase } from "@/app/api/runs/[id]/route";
import { db, rows } from "@/lib/db";
import { startRun, getRun } from "@/lib/runs";
import { releaseChecks } from "@/lib/releaseChecks";
import { closeAccount } from "@/lib/closed";
import { seedKey } from "./key-fixture";
import * as proof from "@/lib/siteProof";

const owner = "user_Release";
const other = "user_Separate";
const signIn = (userId: string) =>
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const input = {
  url: "http://127.0.0.1:23542/boxes",
  goal: "Order mangoes",
  crowd: 5,
  maySubmit: true,
  budget: 1.25,
};
const call = (handler: typeof POST, id: string, origin = "http://localhost") =>
  handler(
    new Request("http://localhost/api/runs/" + id + "/again?source=check", {
      method: handler === DELETE || handler === erase ? "DELETE" : "POST",
      headers: { origin },
    }),
    { params: Promise.resolve({ id }) },
  );
const done = async (id: string, reached = 3) => {
  await db().query(
    "update visits set status = case when seat <= $2 then 'reached' else 'left' end where run_id = $1",
    [id, reached],
  );
  await db().query("update runs set status = 'done', finished_at = now() where id = $1", [id]);
};
const clean = async () => {
  for (const table of [
    "runs",
    "release_checks",
    "api_keys",
    "deleted_visit_usage",
    "visit_limits",
    "closed_accounts",
  ])
    await db().query("delete from " + table + " where owner_id = any($1)", [[owner, other]]);
};
let id: string;
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:23542");
  await clean();
  signIn(owner);
  id = (await startRun(owner, input)).id;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await clean();
  await db().end();
});
async function save() {
  await done(id);
  const response = await call(POST, id);
  expect(response.status).toBe(201);
  return (await response.json()).id as string;
}
test("only finished owner visits can be saved once and removed without deleting the visit", async () => {
  expect((await call(POST, id)).status).toBe(409);
  expect((await call(POST, id, "https://elsewhere.example")).status).toBe(403);
  const check = await save();
  const duplicate = await startRun(owner, { ...input, crowd: 10 });
  await done(duplicate.id);
  expect((await call(POST, duplicate.id)).status).toBe(409);
  signIn(other);
  expect(await releaseChecks(other)).toEqual([]);
  for (const [handler, target] of [
    [POST, id],
    [DELETE, check],
    [again, check],
  ] as const)
    expect((await call(handler, target)).status).toBe(404);
  signIn(owner);
  expect((await call(DELETE, check, "https://elsewhere.example")).status).toBe(403);
  expect((await call(DELETE, check)).status).toBe(204);
  expect(await releaseChecks(owner)).toEqual([]);
  expect(await getRun(owner, id)).toBeTruthy();
});
test("a saved check rechecks the key, proof, budget and active slot through Visit again", async () => {
  const check = await save();
  expect((await call(again, check)).status).toBe(409);
  await seedKey(owner);
  const verify = vi
    .spyOn(proof, "requireProof")
    .mockResolvedValueOnce(Response.json({ proof: {} }, { status: 428 }));
  expect((await call(again, check)).status).toBe(428);
  expect(verify).toHaveBeenCalledWith(owner, new URL(input.url));
  await db().query("insert into visit_limits(owner_id,daily_cents) values ($1,0)", [owner]);
  expect((await call(again, check)).status).toBe(429);
  await db().query("delete from visit_limits where owner_id = $1", [owner]);
  const attempts = await Promise.all([call(again, check), call(again, check)]);
  expect(attempts.map((r) => r.status).sort()).toEqual([201, 429]);
});
test("deletion preserves the saved crowd, permissions and budget, then comparisons resume", async () => {
  const check = await save();
  const crowd = (run: string) =>
    rows("select persona from visits where run_id = $1 order by seat", [run]);
  const original = await crowd(id);
  await seedKey(owner);
  expect((await call(erase, id)).status).toBe(204);
  expect((await releaseChecks(owner))[0].last).toBeNull();
  const first = (await (await call(again, check)).json()).id;
  expect(await getRun(owner, first)).toMatchObject({
    previous_id: null,
    goal: input.goal,
    url: input.url,
    may_submit: true,
    budget: 1.25,
    crowd: 5,
  });
  expect(await crowd(first)).toEqual(original);
  await done(first);
  const next = (await (await call(again, check)).json()).id;
  expect(await crowd(next)).toEqual(original);
  await done(next, 4);
  await db().query(
    "insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped) values ($1,1,'Checkout','Hidden','Show','/','[]',1,1)",
    [next],
  );
  expect(await releaseChecks(owner)).toMatchObject([
    { last: { id: next, reached: 4 }, previous: 3, changes: { new: 1, still: 0, gone: 0 } },
  ]);
  await closeAccount(owner);
  expect(await releaseChecks(owner)).toEqual([]);
  expect(await rows("select 1 from deleted_visit_usage where owner_id=$1", [owner])).toEqual([]);
});

test("the overview matches replay comparisons and respects dismissed findings", async () => {
  const check = await save();
  await seedKey(owner);
  const next = (await (await call(again, check)).json()).id;
  await done(next);
  const record = async (run: string, n: number, title: string | null) => {
    const {
      rows: [seat],
    } = await db().query("select id from visits where run_id = $1 and seat = 1", [run]);
    const page = "/step-" + n;
    await db().query(
      `insert into steps (visit_id, n, page, title, thought, patience, action, target, snag, snag_kind)
        values ($1, $2, $3, 'Shop', 'Order', 3, 'click', $4, $4, 'blocked')`,
      [seat.id, n, page, title],
    );
    if (title)
      await db().query(
        `insert into issues (run_id, rank, title, why, fix, page, evidence, visitors, stopped)
        values ($1, $2, $3, 'Missing', 'Show it', $4, $5, 1, 1)`,
        [run, n, title, page, JSON.stringify([{ visit: seat.id, n }])],
      );
  };
  await record(id, 1, "Basket hidden");
  await record(next, 1, "Basket hidden");
  await record(id, 2, "Payment blocked");
  await record(next, 2, null);
  await record(next, 3, "Search disabled");
  expect((await releaseChecks(owner))[0].changes).toEqual({
    still: 1,
    new: 1,
    gone: 1,
    uncertain: 0,
  });
  await db().query("update issues set review = 'dismissed' where run_id = $1 and rank = 3", [next]);
  expect((await releaseChecks(owner))[0].changes?.new).toBe(0);
});

test("a saved large crowd needs two finished visits even after deleting its original", async () => {
  await db().query("delete from runs where id=$1", [id]);
  id = (await startRun(owner, { ...input, crowd: 25 })).id;
  const check = await save();
  await seedKey(owner);
  const blocked = async () => {
    const response = await call(again, check);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      error: "Until you have 2 finished visits, you can send up to 10 visitors at a time.",
    });
  };
  await blocked();
  expect((await call(erase, id)).status).toBe(204);
  await blocked();
  await done((await startRun(owner, input)).id);
  const next = await call(again, check);
  expect(next.status).toBe(201);
  expect(await getRun(owner, (await next.json()).id)).toMatchObject({
    crowd: 25,
    release_check_id: check,
  });
});
