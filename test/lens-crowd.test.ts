import { resetVisits, seedKey } from "./key-fixture";
import type { Server } from "node:http";
import type { Browser } from "playwright";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { serve } from "../fixtures/serve";
import { DELETE } from "@/app/api/runs/[id]/route";
import { POST as stopRun } from "@/app/api/runs/[id]/stop/route";
import { POST as createRun } from "@/app/api/runs/route";
import { inside, launch } from "@/lib/browser";
import { db, rows } from "@/lib/db";
import { listen } from "@/lib/listen";
import { snapshot } from "@/lib/views";
import { startRun } from "@/lib/runs";
import { dropShots } from "@/lib/shots";
import { claim, walk, wrapUp } from "@/worker/crowd";
import { create, fake } from "./lens-fake";

vi.mock("openai", () => ({
  default: class {
    responses = {
      create: (p: unknown) =>
        (globalThis as unknown as { fakeCreate: (p: unknown) => unknown }).fakeCreate(p),
    };
  },
}));

let browser: Browser, shop: Server;
const port = Number(process.env.TEST_PORT ?? 3091) + 60;
const url = `http://127.0.0.1:${port}`;
const goal = "Order one box of mangoes to be delivered to your home.";
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const shots = async (visit: string) =>
  (await rows("select 1 from shots where visit_id = $1", [visit])).length;
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const ask = (path: string, method: string, headers: Record<string, string> = {}, body?: unknown) =>
  new Request(`http://localhost:3050${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

async function until<T>(read: () => Promise<T | undefined | false>, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const found = await read();
    if (found) return found;
    if (Date.now() > end) throw new Error("timed out");
    await sleep(100);
  }
}

beforeAll(async () => {
  (globalThis as unknown as { fakeCreate: typeof create }).fakeCreate = create;
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port}`;
  shop = await serve(true, port);
  browser = await launch();
});
afterAll(async () => {
  await browser.close();
  shop.close();
  await db().end();
});
beforeEach(async () => {
  fake.calls = 0;
  fake.delay = 0;
  fake.broken = false;
  fake.tokens = { input: 1000, output: 100 };
  await resetVisits();
  await seedKey();
});

test("a visit can be stopped and then deleted, and its screenshots go with it", async () => {
  const run = await startRun("user_test", { url, goal, crowd: 5, maySubmit: true });
  const job = (await claim())!;
  const walking = walk(inside(browser), job);
  await until(
    async () => (await rows("select 1 from steps where visit_id = $1", [job.id])).length > 0,
  );
  expect(await shots(job.id)).toBeGreaterThan(0);
  expect((await stopRun(ask(`/api/runs/${run.id}/stop`, "POST"), context(run.id))).status).toBe(
    204,
  );
  await walking;
  await wrapUp();
  expect((await DELETE(ask(`/api/runs/${run.id}`, "DELETE"), context(run.id))).status).toBe(204);
  expect(await shots(job.id)).toBe(0);
});

test("deleting a stopped visit while a visitor is mid-step leaves no screenshots behind", async () => {
  fake.delay = 1500;
  const run = await startRun("user_test", { url, goal, crowd: 5, maySubmit: true });
  const job = (await claim())!;
  const walking = walk(inside(browser), job);
  await until(async () => fake.calls >= 2);
  await stopRun(ask(`/api/runs/${run.id}/stop`, "POST"), context(run.id));
  await wrapUp();
  expect((await DELETE(ask(`/api/runs/${run.id}`, "DELETE"), context(run.id))).status).toBe(204);
  await walking;
  const left = await shots(job.id);
  await dropShots(run.id);
  expect(left).toBe(0);
});

test("a visitor sent home records nothing more", async () => {
  fake.delay = 1200;
  const run = await startRun("user_test", { url, goal, crowd: 5, maySubmit: true });
  const job = (await claim())!;
  const walking = walk(inside(browser), job);
  await until(async () => fake.calls >= 2);
  await stopRun(ask(`/api/runs/${run.id}/stop`, "POST"), context(run.id));
  const [{ count }] = await rows<{ count: number }>(
    "select count(*)::int from steps where visit_id = $1",
    [job.id],
  );
  await walking;
  const [after] = await rows<{ count: number }>(
    "select count(*)::int from steps where visit_id = $1",
    [job.id],
  );
  await dropShots(run.id);
  expect(after.count).toBe(count);
});

test("a visit that is still running cannot be deleted", async () => {
  const run = await startRun("user_test", { url, goal, crowd: 5, maySubmit: true });
  expect((await DELETE(ask(`/api/runs/${run.id}`, "DELETE"), context(run.id))).status).toBe(409);
  expect(await rows("select 1 from runs where id = $1", [run.id])).toHaveLength(1);
});

test("money spent on an answer that could not be read is still counted", async () => {
  fake.broken = true;
  fake.tokens = { input: 100000, output: 1000 };
  const run = await startRun("user_test", { url, goal, crowd: 5, maySubmit: true });
  const job = (await claim())!;
  await walk(inside(browser), job);
  const [after] = await rows<{ cost: number }>("select cost from runs where id = $1", [run.id]);
  expect(after.cost).toBeGreaterThan(0);
});

test("the spending limit stops new visitors and the overshoot is at most one answer per visitor in the room", async () => {
  fake.tokens = { input: 10000, output: 100 };
  const each = 10000 * 1e-6 + 100 * 5e-6;
  const run = await startRun("user_test", { url, goal, crowd: 25, maySubmit: true, budget: 0.05 });
  const lane = async () => {
    for (let job = await claim(); job; job = await claim()) await walk(inside(browser), job);
  };
  await Promise.all(Array.from({ length: 6 }, lane));
  await wrapUp();
  const [after] = await rows<{ cost: number; status: string; problem: string }>(
    "select cost, status, problem from runs where id = $1",
    [run.id],
  );
  const seen = await rows<{ status: string }>("select status from visits where run_id = $1", [
    run.id,
  ]);
  expect(after.cost).toBeLessThanOrEqual(0.05 + 6 * each + 1e-9);
  expect(after.problem).toContain("limit");
  expect(seen.filter((v) => v.status === "stopped").length).toBeGreaterThan(10);
}, 120000);

test("a page that is not the app's own cannot start a visit through a rebound name", async () => {
  const response = await createRun(
    ask(
      "/api/runs",
      "POST",
      {
        "sec-fetch-site": "same-origin",
        origin: "http://evil.example:3050",
        host: "evil.example:3050",
      },
      { url, goal, crowd: 5, maySubmit: true, allowed: true },
    ),
  );
  expect(response.status).toBe(403);
});

test("a page that is not the app's own cannot delete a visit through a rebound name", async () => {
  const run = await startRun("user_test", { url, goal, crowd: 5, maySubmit: true });
  await db().query("update runs set status = 'done' where id = $1", [run.id]);
  const request = new Request("http://evil.example:3050/api/runs/x", {
    method: "DELETE",
    headers: { "sec-fetch-site": "same-origin", origin: "http://evil.example:3050" },
  });
  expect((await DELETE(request, context(run.id))).status).toBe(403);
});

test("a cross-site page cannot start or delete anything", async () => {
  const start = await createRun(
    ask(
      "/api/runs",
      "POST",
      { "sec-fetch-site": "cross-site" },
      { url, goal, crowd: 5, maySubmit: true, allowed: true },
    ),
  );
  expect(start.status).toBe(403);
  const sameSite = await createRun(
    ask(
      "/api/runs",
      "POST",
      { "sec-fetch-site": "same-site" },
      { url, goal, crowd: 5, maySubmit: true, allowed: true },
    ),
  );
  expect(sameSite.status).toBe(403);
});

test("a wrong crowd size is reported as a wrong crowd size", async () => {
  const response = await createRun(
    ask("/api/runs", "POST", {}, { url, goal, crowd: 7, maySubmit: true, allowed: true }),
  );
  expect(response.status).toBe(400);
  expect((await response.json()).error).not.toMatch(/website address/i);
});

test("live updates carry on after the database connection is cut", async () => {
  const got: string[] = [];
  const off = await listen((id) => got.push(id));
  await db().query("select pg_notify('runs', 'before')");
  await until(async () => got.includes("before"));
  const before = got.length;
  await db().query(
    "select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and query = 'listen runs'",
  );
  await db().query("select pg_notify('runs', 'gap')");
  await sleep(2500);
  const nudged = got.length > before && got.slice(before).includes("");
  await db().query("select pg_notify('runs', 'after')");
  await sleep(500);
  off();
  expect(got).toContain("after");
  expect(nudged).toBe(true);
});

test("grouping cannot start when its input would exhaust the remaining budget", async () => {
  const run = await startRun("user_test", {
    url,
    goal,
    crowd: 5,
    maySubmit: false,
    budget: 0.0001,
  });
  await db().query("update visits set status = 'left', last_page = '/' where run_id = $1", [
    run.id,
  ]);
  await db().query(
    `insert into steps (visit_id,n,page,title,thought,patience,action,snag)
    select id,1,'/','Home','Help',1,'leave','Cannot find the shop' from visits where run_id = $1`,
    [run.id],
  );
  await wrapUp();
  expect(fake.calls).toBe(0);
  expect(await rows("select problem from runs where id = $1", [run.id])).toEqual([
    { problem: expect.stringContaining("budget") },
  ]);
});

test("an expired visitor cannot record a step or revive its lease", async () => {
  const run = await startRun("user_test", { url, goal, crowd: 1, maySubmit: false });
  const job = (await claim())!;
  await db().query("update visits set lease_until = now() - interval '1 second' where id = $1", [
    job.id,
  ]);
  await walk(inside(browser), job);
  expect(await rows("select 1 from steps where visit_id = $1", [job.id])).toEqual([]);
  expect(await claim()).toMatchObject({ id: job.id, run_id: run.id, attempts: 2 });
});

test("a visitor who stops at the final send meets the goal without completing it", async () => {
  const run = await startRun("user_test", {
    url: url + "/details?box=chaunsa&name=Ali&address=Home&phone=%2B923001234567",
    goal,
    crowd: 1,
    maySubmit: false,
  });
  const job = (await claim())!;
  await walk(inside(browser), job);
  const data = await snapshot("user_test", run.id);
  expect(data?.seats[0]).toMatchObject({ status: "reached", goal_outcome: "ready" });
});
