import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { createServer } from "node:http";
import path from "node:path";
import { NextRequest, type NextFetchEvent } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { serve } from "../fixtures/serve";
import { POST as webhook } from "@/app/api/webhooks/route";
import { closeAccount } from "@/lib/closed";
import { db, rows } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { startVisit } from "@/lib/visitLimits";
import { saveShot, shotPath } from "@/lib/shots";
import { proxy } from "@/proxy";
import { finishClosing } from "@/worker/closed";
import { claim } from "@/worker/crowd";
import { host } from "@/worker/host";
import { seedKey } from "./key-fixture";
import { create, fake } from "./lens-fake";

vi.mock("openai", () => ({
  default: class {
    responses = { create: (p: Parameters<typeof create>[0]) => create(p) };
  },
}));
vi.mock("@clerk/nextjs/server", () => {
  const auth = vi.fn(async () => ({ userId: null }));
  type Handler = (read: typeof auth, request: Request) => unknown;
  return { auth, clerkMiddleware: (handler: Handler) => (r: Request) => handler(auth, r) };
});

const secret = Buffer.from("synthetic signing secret");
const port = Number(process.env.TEST_PORT ?? 3091) + 70;
const url = `http://127.0.0.1:${port}/`;
const gone = "user_Gone";
const other = "user_Other";
const folders = new Set<string>();
const folder = (id: string) => path.join(process.cwd(), "data", "runs", id);
let shop: Server;

const deleted = (id: unknown = gone, type = "user.deleted") => ({
  type,
  object: "event",
  data: { id, object: "user", deleted: true },
});
function message(event: unknown, { age = 0, key = secret, id = "msg_1" } = {}) {
  const body = JSON.stringify(event);
  const time = Math.floor(Date.now() / 1000) - age;
  const signature = createHmac("sha256", key).update(`${id}.${time}.${body}`).digest("base64");
  return new NextRequest("https://first-hundred-users.vercel.app/api/webhooks", {
    method: "POST",
    body,
    headers: { "svix-id": id, "svix-timestamp": `${time}`, "svix-signature": `v1,${signature}` },
  });
}
const visit = (owner: string) =>
  startRun(owner, { url, goal: "Order fruit", crowd: 5, maySubmit: false });
const count = async (table: string, owner: string | null = gone) =>
  (await rows(`select 1 from ${table} where owner_id is not distinct from $1`, [owner])).length;
const left = async (owner = gone) =>
  Promise.all(
    ["runs", "api_keys", "visit_limits", "deleted_visit_usage"].map((t) => count(t, owner)),
  );

async function fill(owner: string) {
  const { id } = await visit(owner);
  const [seat] = await rows<{ id: string }>("select id from visits where run_id = $1", [id]);
  await saveShot(seat.id, 1, Buffer.from("picture"));
  await db().query("insert into visit_limits (owner_id, daily_cents) values ($1, 500)", [owner]);
  await db().query(
    "insert into deleted_visit_usage (owner_id, created_at, cost) values ($1, now(), 0.1)",
    [owner],
  );
  await seedKey(owner);
  await mkdir(path.join(folder(id), seat.id), { recursive: true });
  await writeFile(shotPath(id, seat.id, 1), "earlier picture");
  folders.add(folder(id));
  return { id, seat: seat.id };
}

beforeAll(async () => {
  vi.stubEnv("PRACTICE_HOSTS", `127.0.0.1:${port}`);
  shop = await serve(true, port);
});
beforeEach(async () => {
  process.env.CLERK_WEBHOOK_SIGNING_SECRET = `whsec_${secret.toString("base64")}`;
  await db().query("delete from runs");
  for (const table of ["api_keys", "visit_limits", "deleted_visit_usage", "closed_accounts"])
    await db().query(`delete from ${table} where owner_id = any($1)`, [[gone, other]]);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  for (const each of folders) await rm(each, { recursive: true, force: true });
  shop.close();
  await db().end();
});

test("closing an account removes everything of that person and nothing of anyone else", async () => {
  const mine = await fill(gone);
  const theirs = await fill(other);
  const nobody = await visit(other);
  await db().query("update runs set owner_id = null where id = $1", [nobody.id]);

  expect((await webhook(message(deleted()))).status).toBe(204);
  expect(await left()).toEqual([0, 0, 0, 0]);
  expect(await rows("select 1 from visits where run_id = $1", [mine.id])).toHaveLength(0);
  expect(await rows("select 1 from shots where visit_id = $1", [mine.seat])).toHaveLength(0);

  expect((await webhook(message(deleted()))).status).toBe(204);
  await finishClosing();
  expect(existsSync(folder(mine.id))).toBe(false);

  expect(await left(other)).toEqual([1, 1, 1, 1]);
  expect(await count("runs", null)).toBe(1);
  expect(await rows("select 1 from shots where visit_id = $1", [theirs.seat])).toHaveLength(1);
  expect(existsSync(folder(theirs.id))).toBe(true);
});

test("a message that Clerk did not sign just now changes nothing", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await fill(gone);
  const changed = message(deleted(other));
  const bad = [
    message(deleted(), { key: Buffer.from("another secret") }),
    message(deleted(), { age: 600 }),
    new NextRequest(changed.url, {
      method: "POST",
      headers: changed.headers,
      body: JSON.stringify(deleted()),
    }),
    new NextRequest(changed.url, { method: "POST", body: JSON.stringify(deleted()) }),
  ];
  for (const request of bad) expect((await webhook(request)).status).toBe(400);
  delete process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  expect((await webhook(message(deleted()))).status).toBe(400);
  expect(await left()).toEqual([1, 1, 1, 1]);
});

test("other events and events without a usable person are accepted and ignored", async () => {
  await fill(gone);
  const nobody = await visit(other);
  await db().query("update runs set owner_id = null where id = $1", [nobody.id]);
  for (const event of [
    deleted(gone, "user.updated"),
    deleted(gone, "session.ended"),
    deleted(null),
    deleted(""),
    deleted("%"),
    { type: "user.deleted", object: "event", data: { object: "user", deleted: true } },
  ])
    expect((await webhook(message(event))).status).toBe(204);
  expect(await left()).toEqual([1, 1, 1, 1]);
  expect(await count("runs", null)).toBe(1);
  await expect(closeAccount("")).rejects.toThrow();
});

test("Clerk is asked to send again when the database fails, and nothing is half deleted", async () => {
  await fill(gone);
  await db().query("alter table closed_accounts rename to closed_accounts_away");
  try {
    await expect(webhook(message(deleted()))).rejects.toThrow();
  } finally {
    await db().query("alter table closed_accounts_away rename to closed_accounts");
  }
  expect(await left()).toEqual([1, 1, 1, 1]);
});

test("a visitor inside a website stops when the account closes", async () => {
  await seedKey(gone);
  const { id } = await visit(gone);
  const job = await claim();
  expect(job?.run.id).toBe(id);
  fake.delay = 300;
  const walking = host(job!);
  await vi.waitFor(
    async () =>
      expect(await rows("select 1 from steps where visit_id = $1", [job!.id])).not.toHaveLength(0),
    { timeout: 20000, interval: 100 },
  );
  await webhook(message(deleted()));
  const calls = fake.calls;
  await walking;
  fake.delay = 0;
  expect(fake.calls - calls).toBeLessThanOrEqual(5);
  expect(await claim()).toBeUndefined();
  expect(await left()).toEqual([0, 0, 0, 0]);
  expect(await rows("select 1 from steps where visit_id = $1", [job!.id])).toHaveLength(0);
});

test("anything saved just after closing is removed too, then the ID is forgotten", async () => {
  await closeAccount(gone);
  const late = await fill(gone);
  await finishClosing();
  expect(await left()).toEqual([0, 0, 0, 0]);
  expect(await count("closed_accounts")).toBe(1);
  await db().query("update closed_accounts set closed_at = now() - interval '25 hours'");
  await finishClosing();
  expect(existsSync(folder(late.id))).toBe(false);
  expect(await count("closed_accounts")).toBe(0);
});

test("screenshots that could not be removed are tried again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { id } = await fill(gone);
  await closeAccount(gone);
  await db().query("update closed_accounts set closed_at = now() - interval '25 hours'");
  await chmod(folder(id), 0o500);
  try {
    await finishClosing();
  } finally {
    await chmod(folder(id), 0o700);
  }
  expect(await count("closed_accounts")).toBe(1);
  await finishClosing();
  expect(existsSync(folder(id))).toBe(false);
  expect(await count("closed_accounts")).toBe(0);
});

test("only the webhook address skips sign-in", async () => {
  const go = async (path: string) =>
    (
      await proxy(
        new NextRequest(`https://first-hundred-users.vercel.app${path}`, { method: "POST" }),
        {} as NextFetchEvent,
      )
    )?.status;
  expect(await go("/api/webhooks")).toBe(200);
  for (const path of ["/api/webhooks/x", "/api/webhooksx", "/api/runs", "/api/key"])
    expect(await go(path)).toBe(401);
});

test("the missed message check deletes only a person Clerk says is gone", async () => {
  await fill(gone);
  await fill(other);
  const clerk = createServer((request, response) => {
    const id = request.url!.split("/").pop();
    response.statusCode = id === gone ? 404 : id === "user_Broken" ? 500 : 200;
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify(
        response.statusCode === 200
          ? {
              id,
              object: "user",
              email_addresses: [],
              phone_numbers: [],
              web3_wallets: [],
              external_accounts: [],
            }
          : { errors: [{ code: "resource_not_found", message: "not found" }] },
      ),
    );
  });
  clerk.listen(port + 1, "127.0.0.1");
  await once(clerk, "listening");
  const run = (...args: string[]) =>
    new Promise<{ code: number | null; text: string }>((done) => {
      const child = spawn("node_modules/.bin/tsx", ["db/accounts.ts", ...args], {
        env: {
          ...process.env,
          CLERK_SECRET_KEY: "sk_test_synthetic",
          CLERK_API_URL: `http://127.0.0.1:${port + 1}`,
        },
      });
      let text = "";
      child.stdout.on("data", (data) => (text += data));
      child.stderr.on("data", (data) => (text += data));
      child.on("close", (code) => done({ code, text }));
    });
  try {
    const [list, open, broken, wrong] = await Promise.all([
      run(),
      run(other),
      run("user_Broken"),
      run("everyone"),
    ]);
    expect(list).toMatchObject({ code: 0, text: expect.stringContaining(gone) });
    expect(list.text).not.toContain(other);
    expect(open).toMatchObject({ code: 1, text: expect.stringContaining("still open") });
    expect(broken).toMatchObject({ code: 1, text: expect.stringContaining("Nothing changed") });
    expect(wrong.code).toBe(1);
    expect(await left()).toEqual([1, 1, 1, 1]);
    expect(await run(gone)).toMatchObject({ code: 0 });
  } finally {
    clerk.close();
  }
  expect(await left()).toEqual([0, 0, 0, 0]);
  expect(await left(other)).toEqual([1, 1, 1, 1]);
});

test("a start that passed its key check before closure cannot recreate visits", async () => {
  await closeAccount(gone);
  const start = vi.fn(async () => ({ id: "unexpected" }));
  const response = await startVisit(gone, new URL(url), { crowd: 5, budget: 1 }, start);
  expect(response.status).toBe(403);
  expect(start).not.toHaveBeenCalled();
});
