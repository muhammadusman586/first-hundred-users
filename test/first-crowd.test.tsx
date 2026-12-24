import { auth } from "@clerk/nextjs/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import Overview from "@/app/app/page";
import RunPage from "@/app/run/[id]/page";
import { saveCheck } from "@/lib/releaseChecks";
import NewVisit from "@/app/app/new/page";
import { POST as create } from "@/app/api/runs/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { DELETE as remove } from "@/app/api/runs/[id]/route";
import { db, rows } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { seedKey } from "./key-fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), notFound: vi.fn() }));

const owner = "user_FirstCrowd";
const other = "user_FirstOther";
const url = "http://127.0.0.1:4712/";
const visit = { url, goal: "Find fruit", crowd: 5, maySubmit: false };
const sentence = "Until you have 2 finished visits, you can send up to 10 visitors at a time.";
const request = (body: unknown, method = "POST") =>
  new Request("http://localhost/api/runs", { method, body: JSON.stringify(body) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const send = (crowd: number) => create(request({ ...visit, crowd, allowed: true }));

async function past(status: string, crowd = 5, who = owner) {
  const { id } = await startRun(who, { ...visit, crowd });
  await db().query("update runs set status = $2 where id = $1", [id, status]);
  return id;
}
async function form() {
  const page = await NewVisit({ searchParams: Promise.resolve({ url, goal: visit.goal }) });
  const html = renderToStaticMarkup(page);
  const closed = (html.match(/<input[^>]*name="crowd"[^>]*>/g) ?? [])
    .filter((input) => input.includes("disabled"))
    .map((input) => Number(input.match(/value="(\d+)"/)![1]));
  return { closed, told: html.includes(sentence) };
}
async function clear() {
  for (const table of ["runs", "deleted_visit_usage", "api_keys", "release_checks"])
    await db().query(`delete from ${table} where owner_id = any($1)`, [[owner, other]]);
}

beforeEach(async () => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:4712");
  vi.mocked(auth).mockResolvedValue({ userId: owner } as Awaited<ReturnType<typeof auth>>);
  await clear();
  await seedKey(owner);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await clear();
});
afterAll(() => db().end());

test("a new account can send 10 visitors but not 25", async () => {
  const denied = await send(25);
  expect(denied.status).toBe(429);
  expect(await denied.json()).toEqual({ error: sentence });
  expect(await rows("select 1 from runs where owner_id = $1", [owner])).toHaveLength(0);
  expect((await send(10)).status).toBe(201);
});

test("one finished visit does not lift the limit, for new visits or repeats", async () => {
  const id = await past("done", 25);
  expect((await send(25)).status).toBe(429);
  const denied = await again(request({}), context(id));
  expect(denied.status).toBe(429);
  expect(await denied.json()).toEqual({ error: sentence });
});

test("only this person's finished visits count", async () => {
  await past("done");
  for (const status of ["stopped", "failed"]) await past(status);
  for (let i = 0; i < 2; i++) await past("done", 5, other);
  expect((await send(25)).status).toBe(429);
  expect(await form()).toEqual({ closed: [25, 50, 100], told: true });
});

test("two finished visits lift the limit for new visits and repeats", async () => {
  const id = await past("done", 100);
  await past("done");
  const repeated = await again(request({}), context(id));
  expect(repeated.status).toBe(201);
  await db().query("update runs set status = 'stopped' where id = $1", [
    (await repeated.json()).id,
  ]);
  expect((await send(100)).status).toBe(201);
});

test("finished visits still count after they are deleted, also a day later", async () => {
  for (let i = 0; i < 2; i++)
    expect((await remove(request({}, "DELETE"), context(await past("done")))).status).toBe(204);
  expect(await form()).toEqual({ closed: [], told: false });
  await db().query(
    "update deleted_visit_usage set created_at = now() - interval '3 days' where owner_id = $1",
    [owner],
  );
  for (let i = 0; i < 2; i++) {
    const response = await send(25);
    expect(response.status).toBe(201);
    await db().query("delete from runs where id = $1", [(await response.json()).id]);
  }
});

test("a deleted visit that did not finish does not count", async () => {
  await past("done");
  expect((await remove(request({}, "DELETE"), context(await past("stopped")))).status).toBe(204);
  expect((await send(25)).status).toBe(429);
});

test("New visit explains the limit before sending, and says nothing once it is lifted", async () => {
  expect(await form()).toEqual({ closed: [25, 50, 100], told: true });
  await past("done");
  await past("done");
  expect(await form()).toEqual({ closed: [], told: false });
});

test("both repeat actions explain the limit before clicking and unlock after the next report", async () => {
  const id = await past("done", 25);
  expect((await saveCheck(owner, id)).status).toBe(201);
  const report = async () => renderToStaticMarkup(await RunPage(context(id)));
  const overview = async () =>
    renderToStaticMarkup(await Overview({ searchParams: Promise.resolve({}) }));
  for (const page of [report, overview]) {
    const html = await page();
    expect(html).toContain(sentence);
    expect(html).toContain("/app/new?restart=" + id);
  }
  expect(await report()).not.toContain("Visit again</button>");
  const runAgain = async () =>
    (await overview()).match(/<button[^>]*>(?:(?!<button).)*?Run again<\/button>/s)?.[0];
  expect(await runAgain()).toContain('disabled=""');
  await past("done");
  expect(await report()).toContain("Visit again</button>");
  expect(await overview()).not.toContain(sentence);
  expect(await runAgain()).not.toContain('disabled=""');
});
