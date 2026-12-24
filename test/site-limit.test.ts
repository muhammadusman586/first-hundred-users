import { auth } from "@clerk/nextjs/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as create } from "@/app/api/runs/route";
import { DELETE as remove } from "@/app/api/runs/[id]/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { POST as retry } from "@/app/api/runs/[id]/retry/route";
import { closeAccount } from "@/lib/closed";
import { db, rows } from "@/lib/db";
import { siteStarts } from "@/lib/policy";
import { startRun } from "@/lib/runs";
import { siteName, startVisit } from "@/lib/visitLimits";
import { expireSiteVisits } from "@/worker/expire";
import { seedKey } from "./key-fixture";

vi.mock("@/lib/siteProof", () => ({ requireProof: async () => undefined }));

const people = ["user_SiteA", "user_SiteB", "user_SiteC"];
const site = "busy.example";
const input = {
  url: `https://${site}/`,
  goal: "Find fruit",
  crowd: 5,
  maySubmit: false,
  allowed: true,
};
const request = (body: unknown, method = "POST") =>
  new Request("http://localhost/api/runs", { method, body: JSON.stringify(body) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const as = (userId: string) =>
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const start = (url = input.url) => create(request({ ...input, url }));
const fill = (count: number, age = "1 hour") =>
  db().query(
    "insert into site_visits (site, created_at) select $1, now() - $2::interval from generate_series(1, $3)",
    [site, age, count],
  );
const count = async () => (await rows("select 1 from site_visits where site = $1", [site])).length;

async function clear() {
  for (const table of [
    "runs",
    "deleted_visit_usage",
    "visit_limits",
    "api_keys",
    "closed_accounts",
  ])
    await db().query(`delete from ${table} where owner_id = any($1)`, [people]);
  await db().query("delete from site_visits where site like '%.example'");
}
async function finished(owner: string) {
  const { id } = await startRun(owner, input);
  await db().query("update runs set status = 'done' where id = $1", [id]);
  const [{ id: visit }] = await rows<{ id: string }>(
    "update visits set status = 'left' where run_id = $1 and seat = 4 returning id",
    [id],
  );
  const [{ id: issue }] = await rows<{ id: string }>(
    "insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped) values($1,1,'Add','Hidden','Show','/',$2,1,1) returning id",
    [id, JSON.stringify([{ visit, n: 1 }])],
  );
  return { id, visit, issue };
}

beforeEach(async () => {
  vi.stubEnv("PRACTICE_HOSTS", "");
  await clear();
  for (const person of people) await seedKey(person);
  as(people[0]);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await clear();
});

test("the limit counts everyone and says when the next visit can start", async () => {
  await fill(1, "23 hours");
  await fill(siteStarts - 2);
  expect((await start()).status).toBe(201);
  as(people[1]);
  const denied = await start();
  expect(denied.status).toBe(429);
  const body = await denied.json();
  expect(body.error).toBe(
    `This website has had ${siteStarts} visits in 24 hours, the most we allow from everyone together.`,
  );
  const wait = new Date(body.retryAt).getTime() - Date.now();
  expect(wait).toBeGreaterThan(59 * 60_000);
  expect(wait).toBeLessThanOrEqual(61 * 60_000);
  expect(await rows("select 1 from runs where owner_id = $1", [people[1]])).toEqual([]);
  expect((await start("https://quiet.example/")).status).toBe(201);
});

test("people starting together cannot pass the limit", async () => {
  await fill(siteStarts - 1);
  const url = new URL(input.url);
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  let entered = () => {};
  const inside = new Promise<void>((done) => (entered = done));
  const first = startVisit(people[0], url, { crowd: 5, budget: 1 }, async (client) => {
    entered();
    await held;
    return startRun(people[0], input, client);
  });
  await inside;
  const second = startVisit(people[1], url, { crowd: 5, budget: 1 }, (client) =>
    startRun(people[1], input, client),
  );
  await Promise.race([second, new Promise((done) => setTimeout(done, 500))]);
  release();
  expect((await first).status).toBe(201);
  const denied = await second;
  expect(denied.status).toBe(429);
  expect((await denied.json()).error).toContain("This website");
  expect(await count()).toBe(siteStarts);
});

test("repeats and retries count and are refused at the limit", async () => {
  const { id, visit, issue } = await finished(people[0]);
  const starts = [
    () => again(request({}), context(id)),
    () => retry(request({ visit, issue, change: "hands" }), context(id)),
  ];
  for (const [i, begin] of starts.entries()) {
    const ok = await begin();
    expect(ok.status).toBe(201);
    expect(await count()).toBe(i + 1);
    await db().query("delete from runs where id = $1", [(await ok.json()).id]);
  }
  await fill(siteStarts - 2);
  for (const begin of starts) {
    const denied = await begin();
    expect(denied.status).toBe(429);
    expect((await denied.json()).error).toContain("This website");
  }
});

test("deleting a visit or closing the account does not reset the count", async () => {
  const { id } = await (await start()).json();
  await db().query("update runs set status = 'stopped' where id = $1", [id]);
  expect((await remove(request({}, "DELETE"), context(id))).status).toBe(204);
  expect(await count()).toBe(1);
  await closeAccount(people[0]);
  expect(await count()).toBe(1);
});

test("another spelling or port is the same website, a subdomain is not", async () => {
  for (const address of [
    "http://busy.example",
    "https://BUSY.example:80/shop",
    "https://busy.example./",
    "https://www.busy.example/",
  ])
    expect(siteName(new URL(address)), address).toBe(site);
  expect(siteName(new URL("https://shop.busy.example"))).toBe("shop.busy.example");
});

test("old entries stop counting and are cleared by the worker", async () => {
  await fill(siteStarts, "24 hours");
  expect((await start()).status).toBe(201);
  expect(await count()).toBe(siteStarts + 1);
  await expireSiteVisits();
  expect(await count()).toBe(1);
});

test("only a local practice site has no website limit", async () => {
  await fill(siteStarts);
  vi.stubEnv("PRACTICE_HOSTS", site);
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("ALLOWED_USERS", people[0]);
  expect((await start()).status).toBe(429);
  vi.stubEnv("VERCEL", "");
  expect((await start()).status).toBe(201);
  expect(await count()).toBe(siteStarts);
});
