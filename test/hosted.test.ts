import * as checks from "@/app/api/release-checks/[id]/route";
import { POST as verifySite } from "@/app/api/site-proof/route";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { auth } from "@clerk/nextjs/server";
import { NextRequest, type NextFetchEvent } from "next/server";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import * as key from "@/app/api/key/route";
import * as runs from "@/app/api/runs/route";
import * as run from "@/app/api/runs/[id]/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { GET as live } from "@/app/api/runs/[id]/live/route";
import { GET as report } from "@/app/api/runs/[id]/report/route";
import { PUT as review } from "@/app/api/runs/[id]/review/route";
import { POST as retry } from "@/app/api/runs/[id]/retry/route";
import { POST as stop } from "@/app/api/runs/[id]/stop/route";
import { GET as shot } from "@/app/api/shots/[visit]/[n]/route";
import { requireAccount } from "@/lib/account";
import { connectionString, db, rows } from "@/lib/db";
import { allowed } from "@/lib/hosted";
import { fromOutside } from "@/lib/http";
import { startRun } from "@/lib/runs";
import { snapshot } from "@/lib/views";
import { proxy } from "@/proxy";
import { checkIn, doorbell, unfinished } from "@/worker/idle";

vi.mock("@clerk/nextjs/server", () => {
  const auth = vi.fn(async () => ({ userId: "user_test" }));
  type Handler = (read: typeof auth, request: Request) => unknown;
  return { auth, clerkMiddleware: (handler: Handler) => (r: Request) => handler(auth, r) };
});

const host = "first-hundred-users.vercel.app";
const as = (userId: string | null) =>
  vi
    .mocked(auth)
    .mockResolvedValue({ userId, redirectToSignIn: () => "sign-in" } as unknown as Awaited<
      ReturnType<typeof auth>
    >);
const online = (users?: string) => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", host);
  vi.stubEnv("ALLOWED_USERS", users);
};
const visit = () =>
  startRun("user_test", {
    url: "https://shop.example/",
    goal: "Order fruit",
    crowd: 5,
    maySubmit: false,
  });

beforeEach(async () => {
  as("user_test");
  await db().query("delete from runs");
  await db().query("delete from worker_seen");
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => db().end());

test("the hosted app lets in only listed people, and nobody when the list is empty", () => {
  expect(allowed("user_a")).toBe(true);
  for (const empty of [undefined, "", " , "]) {
    online(empty);
    expect(allowed("user_a")).toBe(false);
  }
  online("user_a, user_b");
  expect(["user_a", "user_b", "user_", "user_ab", ""].map(allowed)).toEqual([
    true,
    true,
    false,
    false,
    false,
  ]);
});

test("a remote database closes the door even without Vercel's settings", () => {
  vi.stubEnv("DATABASE_URL", "postgres://u:p@ep-a.us-east-1.aws.neon.tech/db");
  expect(allowed("user_a")).toBe(false);
  for (const near of ["postgres", "localhost", "127.0.0.1", "[::1]"]) {
    vi.stubEnv("DATABASE_URL", `postgres://u:p@${near}:5432/db`);
    expect(allowed("user_a")).toBe(true);
  }
});

test("every API route refuses signed-out and unlisted people by itself", async () => {
  online("user_a");
  const context = {
    params: Promise.resolve({ id: crypto.randomUUID(), visit: crypto.randomUUID(), n: "1" }),
  };
  const routes = [
    checks.POST,
    checks.DELETE,
    verifySite,
    key.PUT,
    key.DELETE,
    runs.POST,
    run.GET,
    run.DELETE,
    again,
    live,
    report,
    retry,
    review,
    stop,
    shot,
  ] as ((request: Request, context: unknown) => Promise<Response>)[];
  for (const who of [null, "user_stranger"]) {
    as(who);
    for (const route of routes)
      expect((await route(new Request(`https://${host}/api`), context)).status).toBe(401);
  }
});

test("the front door answers each kind of visitor", async () => {
  online("user_a");
  const go = async (path: string) => {
    const response = await proxy(
      new NextRequest(`https://${host}${path}`),
      {} as unknown as NextFetchEvent,
    );
    return response && [response.status, response.headers.get("location")];
  };
  as(null);
  expect(await go("/api/runs")).toEqual([401, null]);
  expect(await go("/app/new")).toEqual([307, `https://${host}/sign-in?redirect_url=%2Fapp%2Fnew`]);
  expect((await go("/not-open"))?.[0]).toBe(307);
  as("user_stranger");
  expect(await go("/api/runs")).toEqual([403, null]);
  expect(await go("/app")).toEqual([307, `https://${host}/not-open`]);
  expect(await go("/run/x")).toEqual([307, `https://${host}/not-open`]);
  expect(await go("/not-open")).toBeUndefined();
  await expect(requireAccount()).rejects.toMatchObject({
    digest: expect.stringContaining("/not-open"),
  });
  as("user_a");
  expect(await go("/api/runs")).toBeUndefined();
  expect(await go("/app")).toBeUndefined();
  expect(await requireAccount()).toBe("user_a");
});

test("the API answers its own address and no other", () => {
  const ask = (name: string, headers: Record<string, string> = {}) =>
    fromOutside(new Request(`https://${name}/api/runs`, { headers: { host: name, ...headers } }));
  expect(ask(host)).toBe(true);
  online("user_a");
  expect(ask(host)).toBe(false);
  expect(ask(host, { origin: `https://${host}`, "sec-fetch-site": "same-origin" })).toBe(false);
  expect(ask(host, { origin: "https://evil.example" })).toBe(true);
  expect(ask(host, { "sec-fetch-site": "cross-site" })).toBe(true);
  expect(ask("evil.example")).toBe(true);
  expect(ask(`${host}.evil.example`)).toBe(true);
});

test("a remote database is always reached with a checked certificate", () => {
  expect(connectionString()).toBe(process.env.DATABASE_URL);
  for (const weak of ["", "?sslmode=require", "?sslmode=no-verify&uselibpqcompat=true"]) {
    vi.stubEnv("DATABASE_URL", `postgres://u:p@ep-a-pooler.us-east-1.aws.neon.tech/db${weak}`);
    expect(connectionString()).toBe(
      "postgres://u:p@ep-a-pooler.us-east-1.aws.neon.tech/db?sslmode=verify-full",
    );
  }
  expect(connectionString(true)).toBe(
    "postgres://u:p@ep-a.us-east-1.aws.neon.tech/db?sslmode=verify-full",
  );
});

test("a waiting visit says when no worker is there", async () => {
  const { id } = await visit();
  const away = async () => (await snapshot("user_test", id))!.away;
  expect(await away()).toBe(false);
  await db().query("update runs set created_at = now() - interval '1 minute'");
  expect(await away()).toBe(true);
  await checkIn();
  expect(await away()).toBe(false);
  await db().query("update worker_seen set at = now() - interval '1 minute'");
  expect(await away()).toBe(true);
  await checkIn();
  expect(await rows("select 1 from worker_seen")).toHaveLength(1);
  await db().query("delete from worker_seen");
  await db().query("update runs set status = 'done'");
  expect(await away()).toBe(false);
});

test("an idle worker looks at the database only when the bell changes", async () => {
  let body = "1";
  let status = 200;
  const server = createServer((_, response) => response.writeHead(status).end(body));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const rang = doorbell(`http://127.0.0.1:${(server.address() as AddressInfo).port}/wake`);
  expect([await rang(), await rang()]).toEqual([true, false]);
  body = "2";
  expect([await rang(), await rang()]).toEqual([true, false]);
  status = 500;
  body = "broken";
  expect(await rang()).toBe(false);
  vi.useFakeTimers({ now: Date.now() + 3_700_000, toFake: ["Date"] });
  expect([await rang(), await rang()]).toEqual([true, false]);
  vi.useRealTimers();
  server.close();
  expect(await rang()).toBe(false);
  expect(await doorbell(undefined)()).toBe(true);
});

test("a worker stays awake while any visit is unfinished", async () => {
  expect(await unfinished()).toBe(false);
  await visit();
  expect(await unfinished()).toBe(true);
  await db().query("update runs set status = 'reading'");
  expect(await unfinished()).toBe(true);
  await db().query("update runs set status = 'done'");
  expect(await unfinished()).toBe(false);
});
