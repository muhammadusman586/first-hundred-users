import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { auth } from "@clerk/nextjs/server";
import { DELETE } from "@/app/api/runs/[id]/route";
import { POST as stop } from "@/app/api/runs/[id]/stop/route";
import { db, rows } from "@/lib/db";
import * as ai from "@/lib/openai";
import { startRun, stopRun } from "@/lib/runs";
import { claim, wrapUp } from "@/worker/crowd";

beforeEach(async () => {
  vi.mocked(auth).mockResolvedValue({ userId: "user_test" } as Awaited<ReturnType<typeof auth>>);
  await db().query("delete from runs");
});
afterAll(() => db().end());

const start = (crowd = 5) =>
  startRun("user_test", {
    url: "https://example.com",
    goal: "Look around",
    crowd,
    maySubmit: false,
  });

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const send = (handler: typeof stop | typeof DELETE, id: string, method: string) =>
  handler(
    new Request("http://localhost/api/runs/" + id, {
      method,
      headers: { "sec-fetch-site": "same-origin" },
    }),
    context(id),
  );
const run = async (id: string) =>
  (
    await rows<{ status: string; problem: string | null; finished: boolean }>(
      "select status, problem, finished_at is not null as finished from runs where id = $1",
      [id],
    )
  )[0];
const seats = (id: string) =>
  rows<{ seat: number; status: string }>(
    "select seat, status from visits where run_id = $1 order by seat",
    [id],
  );

async function walkIn(id: string, seat: number, status: string) {
  await db().query(
    "update visits set status = $3, last_page = '/cart', lease_until = null where run_id = $1 and seat = $2",
    [id, seat, status],
  );
  await db().query(
    "insert into steps (visit_id,n,page,title,thought,patience,action,target,snag,snag_kind) select id,1,'/cart','Cart','Oops',2,'click','Checkout','Checkout is covered','blocked' from visits where run_id = $1 and seat = $2",
    [id, seat],
  );
}

test("stopping when nobody got inside closes the visit in the request, with no worker", async () => {
  const { id } = await start();
  expect((await send(stop, id, "POST")).status).toBe(204);
  expect(await run(id)).toEqual({ status: "stopped", problem: null, finished: true });
  expect((await seats(id)).every((s) => s.status === "stopped")).toBe(true);
  expect((await send(DELETE, id, "DELETE")).status).toBe(204);
  expect(await rows("select 1 from runs where id = $1", [id])).toHaveLength(0);
});

test("a visitor who was claimed but had not opened a page yet still counts as nobody inside", async () => {
  const { id } = await start();
  expect(await claim()).toBeTruthy();
  await stopRun("user_test", id);
  expect(await run(id)).toMatchObject({ status: "stopped" });
  expect((await seats(id)).every((s) => s.status === "stopped")).toBe(true);
});

test("stopping with the money spent and nobody inside keeps the limit message", async () => {
  const { id } = await start();
  await db().query("update runs set cost = budget where id = $1", [id]);
  await stopRun("user_test", id);
  const closed = await run(id);
  expect(closed.status).toBe("stopped");
  expect(closed.problem).toContain("limit");
});

test("stopping twice or after the visit ended changes nothing", async () => {
  const { id } = await start();
  expect(await stopRun("user_test", id)).toBe(true);
  const before = await rows("select * from runs where id = $1", [id]);
  expect(await stopRun("user_test", id)).toBe(false);
  expect(await rows("select * from runs where id = $1", [id])).toEqual(before);
  expect((await send(stop, id, "POST")).status).toBe(204);
});

test("someone else cannot stop the visit", async () => {
  const { id } = await start();
  expect(await stopRun("user_other", id)).toBe(false);
  expect((await run(id)).status).toBe("visiting");
  expect((await seats(id)).every((s) => s.status === "waiting")).toBe(true);
});

test("when someone was inside the visit stays open for the worker to group, and can be deleted if it never comes", async () => {
  const { id } = await start();
  await walkIn(id, 1, "visiting");
  await walkIn(id, 2, "left");
  await stopRun("user_test", id);
  expect((await run(id)).status).toBe("visiting");
  expect((await seats(id)).map((s) => s.status)).toEqual([
    "stopped",
    "left",
    "stopped",
    "stopped",
    "stopped",
  ]);
  expect((await send(DELETE, id, "DELETE")).status).toBe(204);
  expect(await rows("select 1 from runs where id = $1", [id])).toHaveLength(0);
});

test("when the worker comes back it still groups what was found", async () => {
  const { id } = await start();
  await walkIn(id, 2, "left");
  await stopRun("user_test", id);
  const ask = vi.spyOn(ai, "ask").mockResolvedValueOnce({
    cost: 0.01,
    answer: {
      issues: [
        { title: "Checkout is covered", why: "", fix: "", snags: ["s1"], previousRank: 1e12 },
      ],
    },
  });
  try {
    await wrapUp();
  } finally {
    ask.mockRestore();
  }
  expect(await run(id)).toMatchObject({ status: "done", finished: true });
  expect(await rows("select title from issues where run_id = $1", [id])).toEqual([
    { title: "Checkout is covered" },
  ]);
});

test("a visit with visitors still waiting or inside cannot be deleted", async () => {
  const { id } = await start();
  expect((await send(DELETE, id, "DELETE")).status).toBe(409);
  await db().query("update visits set status = 'left' where seat > 1 and run_id = $1", [id]);
  await db().query("update visits set status = 'visiting' where seat = 1 and run_id = $1", [id]);
  expect((await send(DELETE, id, "DELETE")).status).toBe(409);
  expect(await rows("select 1 from runs where id = $1", [id])).toHaveLength(1);
});

test("a visit being read by the worker cannot be deleted", async () => {
  const { id } = await start();
  await db().query("update visits set status = 'left' where run_id = $1", [id]);
  await db().query("update runs set status = 'reading' where id = $1", [id]);
  expect((await send(DELETE, id, "DELETE")).status).toBe(409);
});

test("stopping while workers claim never leaves a visitor inside a closed visit", async () => {
  for (let round = 0; round < 15; round++) {
    const { id } = await start(5);
    await Promise.all([
      stopRun("user_test", id),
      ...Array.from({ length: 4 }, () => claim()),
      stopRun("user_test", id),
    ]);
    const closed = await run(id);
    expect(closed.status).toBe("stopped");
    expect((await seats(id)).filter((s) => ["waiting", "visiting"].includes(s.status))).toEqual([]);
    expect(await claim()).toBeUndefined();
    await db().query("delete from runs");
  }
});

test("stopping while the worker wraps up leaves one clean ending", async () => {
  for (let round = 0; round < 15; round++) {
    const { id } = await start(5);
    await db().query("update visits set status = 'left', last_page = '/' where run_id = $1", [id]);
    const ask = vi.spyOn(ai, "ask");
    try {
      await Promise.all([stopRun("user_test", id), wrapUp()]);
      await wrapUp();
    } finally {
      ask.mockRestore();
    }
    const ended = await run(id);
    expect(ended.status).toBe("done");
    expect((await seats(id)).every((s) => s.status === "left")).toBe(true);
    await db().query("delete from runs");
  }
});

test("deleting while the worker wraps up never removes a visit that is being read", async () => {
  for (let round = 0; round < 15; round++) {
    const { id } = await start(5);
    await db().query("update visits set status = 'left', last_page = '/' where run_id = $1", [id]);
    const [response] = await Promise.all([send(DELETE, id, "DELETE"), wrapUp()]);
    const left = await rows<{ status: string }>("select status from runs where id = $1", [id]);
    if (response.status === 204) expect(left).toEqual([]);
    else {
      expect(response.status).toBe(409);
      expect(left).toHaveLength(1);
    }
    await db().query("delete from runs");
  }
});
