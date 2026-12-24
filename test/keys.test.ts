import { POST as check } from "@/app/api/key/check/route";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { claim, walk, wrapUp } from "@/worker/crowd";
import { startRun } from "@/lib/runs";
import { snapshot } from "@/lib/views";
import { POST as start } from "@/app/api/runs/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { GET as live } from "@/app/api/runs/[id]/live/route";
import { inside, launch } from "@/lib/browser";
import { generate, VisitEnded } from "@/lib/provider";
import { DELETE, PUT } from "@/app/api/key/route";
import { db, rows } from "@/lib/db";
import { keyStatus, readKey, saveKey, removeKey } from "@/lib/keys";
import { seal, unseal, version } from "@/lib/vault";

const owner = "user_test";
const key = "planted-" + randomBytes(18).toString("hex");
const port = Number(process.env.TEST_PORT ?? 3091) + 70;
const base = `http://127.0.0.1:${port}`;
let status = 200;
let retryAfter = "0";
let recoverAt = 0;
let code = "";
let checks = 0;
const sent: string[] = [];
const server = createServer((request, response) => {
  if (request.url === "/v1/responses") sent.push(request.headers.authorization ?? "");
  if (request.url === "/v1/models") checks++;
  if (request.url === "/v1/models" && status === 200) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ object: "list", data: [] }));
    return;
  }
  if (request.url === "/") {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<h1>Hello</h1>");
    return;
  }
  if (recoverAt && sent.length === recoverAt) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        object: "response",
        output: [
          {
            type: "message",
            role: "assistant",
            content: [{ type: "output_text", text: '{"issues":[]}' }],
          },
        ],
      }),
    );
    return;
  }
  response.setHeader("retry-after", retryAfter);
  response.writeHead(status, { "content-type": "application/json" });
  response.end(
    JSON.stringify(
      status === 200 ? { object: "list", data: [] } : { error: { message: key, code } },
    ),
  );
});
const put = (input: string) =>
  PUT(
    new Request("http://localhost/api/key", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: input }),
    }),
  );

beforeAll(async () => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:" + port);
  vi.stubEnv("KEY_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("OPENAI_BASE_URL", base + "/v1");
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
});
beforeEach(async () => {
  sent.length = 0;
  retryAfter = "0";
  recoverAt = 0;
  await db().query("delete from runs");
  status = 200;
  code = "";
  await db().query("delete from api_keys where owner_id = $1", [owner]);
});
afterAll(async () => {
  server.close();
  await removeKey(owner);
  await db().end();
  vi.unstubAllEnvs();
});

test("encrypted records bind the owner, nonce, version and secret", () => {
  const a = seal(owner, key);
  expect(a.equals(seal(owner, key))).toBe(false);
  expect(unseal(owner, a, version)).toBe(key);
  expect(() => unseal("other", a, version)).toThrow();
  expect(() => unseal(owner, a, version + 1)).toThrow();
  const altered = Buffer.from(a);
  altered[15] ^= 1;
  expect(() => unseal(owner, altered, version)).toThrow();
  const original = process.env.KEY_SECRET;
  try {
    process.env.KEY_SECRET = randomBytes(32).toString("hex");
    expect(() => unseal(owner, a, version)).toThrow();
    delete process.env.KEY_SECRET;
    expect(() => seal(owner, key)).toThrow("KEY_SECRET");
    process.env.KEY_SECRET = "short";
    expect(() => seal(owner, key)).toThrow("KEY_SECRET");
  } finally {
    process.env.KEY_SECRET = original;
  }
});

test("save, replace and remove expose only a suffix and dates", async () => {
  const result = await put(key);
  expect(result.status).toBe(200);
  const body = await result.json();
  expect(body).toEqual({
    last4: key.slice(-4),
    created_at: expect.any(String),
    checked_at: expect.any(String),
  });
  const [stored] = await rows<{ encrypted_value: Buffer }>(
    "select * from api_keys where owner_id = $1",
    [owner],
  );
  expect(stored.encrypted_value.includes(key)).toBe(false);
  expect(JSON.stringify(stored)).not.toContain(key);
  expect(await readKey(owner)).toBe(key);
  await saveKey(owner, key + "next");
  expect((await keyStatus(owner))?.last4).toBe("next");
  expect(await readKey(owner)).toBe(key + "next");
  expect((await DELETE(new Request("http://localhost/api/key", { method: "DELETE" }))).status).toBe(
    204,
  );
  expect(await keyStatus(owner)).toBeNull();
  await expect(readKey(owner)).rejects.toMatchObject({ reason: "missing" });
});

test("Settings distinguishes local validation from an OpenAI rejection", async () => {
  const before = checks;
  const short = await put("short");
  expect(short.status).toBe(400);
  expect((await short.json()).error).toContain("too short");
  expect((await (await put("not a valid key")).json()).error).toContain("without spaces");
  expect(checks).toBe(before);
  status = 401;
  const rejected = await (await put(key)).json();
  expect(checks).toBe(before + 1);
  expect(rejected.error).toContain("OpenAI rejected");
  expect(rejected.error).not.toContain("Settings");
});

test.each([
  [401, "invalid", "rejected"],
  [403, "permission", "permission"],
  [429, "rate_limit_exceeded", "rate limiting"],
  [429, "insufficient_quota", "credit"],
  [503, "down", "reach"],
] as const)(
  "provider %s %s is sanitized and keeps the previous key",
  async (http, reason, expected) => {
    await saveKey(owner, key);
    status = http;
    code = reason;
    const response = await put(key + "next");
    const text = await response.text();
    expect(response.ok).toBe(false);
    expect(text).toContain(expected);
    expect(text).not.toContain(key);
    expect(await readKey(owner)).toBe(key);
  },
);

const visit = { url: base, goal: "Read the welcome", crowd: 5, maySubmit: false };

test("starting and repeating need a saved key", async () => {
  const request = new Request("http://localhost/api/runs", {
    method: "POST",
    body: JSON.stringify({ ...visit, allowed: true }),
  });
  expect((await start(request)).status).toBe(409);
  const run = await startRun(owner, visit);
  await db().query("update runs set status = 'done' where id = $1", [run.id]);
  expect((await again(request, { params: Promise.resolve({ id: run.id }) })).status).toBe(409);
});

test("parallel owners send independent keys, stop on no credit and never expose the provider error", async () => {
  const second = "another";
  const browser = await launch();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const controller = new AbortController();
  try {
    await Promise.all([saveKey(owner, key), saveKey(second, key + "other")]);
    const a = await startRun(owner, { ...visit, crowd: 1 });
    const b = await startRun(second, { ...visit, crowd: 1 });
    const jobs = [(await claim())!, (await claim())!];
    expect(JSON.stringify(jobs)).not.toContain(key);
    const updates = await live(new Request("http://localhost", { signal: controller.signal }), {
      params: Promise.resolve({ id: a.id }),
    });
    status = 429;
    code = "insufficient_quota";
    await Promise.all(jobs.map((job) => walk(inside(browser), job)));
    expect(sent.sort()).toEqual(["Bearer " + key, "Bearer " + key + "other"].sort());
    expect(await claim()).toBeUndefined();
    for (const [who, id] of [
      [owner, a.id],
      [second, b.id],
    ]) {
      const data = await snapshot(who, id);
      expect(data?.run).toMatchObject({
        status: "stopped",
        stop_reason: "credit",
        problem: expect.stringContaining("credit"),
      });
      expect(JSON.stringify(data)).not.toContain(key);
    }
    controller.abort();
    expect(await updates.text()).not.toContain(key);
    expect(JSON.stringify(log.mock.calls)).not.toContain(key);
  } finally {
    controller.abort();
    log.mockRestore();
    await browser.close();
    await removeKey(second);
  }
});

test("removal stops only that account, including work in flight and grouping", async () => {
  await saveKey(owner, key);
  const run = await startRun(owner, visit);
  await claim();
  const grouping = await startRun(owner, visit);
  await db().query("update runs set status = 'reading' where id = $1", [grouping.id]);
  const other = await startRun("another", visit);
  await removeKey(owner);
  expect((await snapshot(owner, run.id))?.run.stop_reason).toBe("removed");
  expect((await snapshot(owner, run.id))?.seats.every((s) => s.status === "stopped")).toBe(true);
  expect((await snapshot(owner, grouping.id))?.run.status).toBe("stopped");
  expect((await snapshot("another", other.id))?.run.status).toBe("visiting");
});

test.each([true, false])(
  "grouping fails once on an invalid or missing key, saved=%s",
  async (saved) => {
    if (saved) await saveKey(owner, key);
    const run = await startRun(owner, visit);
    await db().query("update visits set status = 'left' where run_id = $1", [run.id]);
    await db().query(
      `insert into steps (visit_id,n,page,title,thought,patience,action,snag)
    select id, 1, '/', 'Home', 'Oops', 1, 'leave', 'Lost' from visits where run_id = $1`,
      [run.id],
    );
    status = 401;
    await wrapUp();
    await wrapUp();
    expect(sent.length).toBe(saved ? 1 : 0);
    const data = await snapshot(owner, run.id);
    expect(data?.run.status).toBe("stopped");
    expect(data?.run.problem).toContain("Settings");
    expect(JSON.stringify(data)).not.toContain(key);
  },
);

test("short rate limits retry twice at most", async () => {
  status = 429;
  const load = vi.fn(async () => key);
  await expect(generate(load, (client) => client.models.list())).rejects.toMatchObject({
    reason: "limited",
  });
  expect(load).toHaveBeenCalledTimes(3);
});

test("persistent 429s fail the whole visit even after a previous attempt opened a page", async () => {
  await saveKey(owner, key);
  const run = await startRun(owner, visit);
  await db().query("update visits set attempts = 2, last_page = '/' where run_id = $1", [run.id]);
  const browser = await launch();
  try {
    status = 429;
    for (let i = 0; i < visit.crowd; i++) await walk(inside(browser), (await claim())!);
    await wrapUp();
    expect(sent).toHaveLength(visit.crowd * 3);
    expect((await snapshot(owner, run.id))?.run).toMatchObject({
      status: "failed",
      stop_reason: "limited",
      problem: expect.stringContaining("start again"),
    });
  } finally {
    await browser.close();
  }
});

test.each([429, 503])(
  "visitor %i retries locally then returns to the queue without stopping peers",
  async (http) => {
    await saveKey(owner, key);
    const run = await startRun(owner, visit);
    const browser = await launch();
    try {
      status = http;
      await walk(inside(browser), (await claim())!);
      expect(sent.length).toBe(3);
      expect((await snapshot(owner, run.id))?.run.status).toBe("visiting");
      expect((await claim())?.attempts).toBe(2);
    } finally {
      await browser.close();
    }
  },
);

test.each([
  [400, "request"],
  [404, "model"],
] as const)("a %i fails only one visitor with no retry", async (http, reason) => {
  await saveKey(owner, key);
  const run = await startRun(owner, visit);
  const browser = await launch();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    status = http;
    await walk(inside(browser), (await claim())!);
    expect(sent.length).toBe(1);
    const result = await snapshot(owner, run.id);
    expect(result?.run.status).toBe("visiting");
    expect(result?.seats[0]).toMatchObject({
      status: "failed",
      ending: expect.stringContaining(reason),
    });
    expect(result?.seats[1].status).toBe("waiting");
    expect(JSON.stringify(log.mock.calls)).toContain(reason);
    expect(JSON.stringify(log.mock.calls)).not.toContain(key);
  } finally {
    log.mockRestore();
    await browser.close();
  }
});

test("retry-after controls the delay and a stop cancels the next request", async () => {
  status = 429;
  retryAfter = "0.1";
  const active = vi.fn(async () => false);
  const before = Date.now();
  const read = vi.fn(async () => key);
  await expect(generate({ read, active }, (client) => client.models.list())).rejects.toBeInstanceOf(
    VisitEnded,
  );
  expect(Date.now() - before).toBeGreaterThanOrEqual(95);
  expect(read).toHaveBeenCalledTimes(1);
  retryAfter = "45";
  await expect(generate(read, (client) => client.models.list())).rejects.toMatchObject({
    reason: "limited",
    retryAfter: 45000,
  });
  expect(read).toHaveBeenCalledTimes(2);
});

test.each([429, 500])("grouping recovers from %i without replaying visitors", async (http) => {
  await saveKey(owner, key);
  const run = await startRun(owner, visit);
  await db().query("update visits set status = 'left' where run_id = $1", [run.id]);
  await db().query(
    `insert into steps (visit_id, n, page, title, thought, patience, action, snag)
 select id, 1, '/', 'Home', 'Oops', 1, 'leave', 'Lost' from visits where run_id = $1`,
    [run.id],
  );
  status = http;
  recoverAt = 4;
  await wrapUp();
  expect(sent.length).toBe(3);
  expect((await snapshot(owner, run.id))?.run.status).toBe("reading");
  await wrapUp();
  expect(sent.length).toBe(4);
  expect((await snapshot(owner, run.id))?.run.status).toBe("done");
});

test("rechecks are atomic, owner-only and keep the last successful check on rejection", async () => {
  const run = () =>
    check(new Request("http://localhost/api/key/check?owner=user_Different", { method: "POST" }));
  expect((await run()).status).toBe(400);
  await saveKey(owner, key);
  await db().query("update api_keys set checked_at=now()-interval '1 day' where owner_id=$1", [
    owner,
  ]);
  const before = await keyStatus(owner);
  const count = checks;
  const responses = await Promise.all([run(), run()]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 429]);
  expect(checks).toBe(count + 1);
  const success = await keyStatus(owner);
  expect(success!.checked_at.getTime()).toBeGreaterThan(before!.checked_at.getTime());
  for (const response of responses) expect(await response.text()).not.toContain(key);
  await db().query("update api_keys set check_started_at=null where owner_id=$1", [owner]);
  status = 401;
  const rejected = await run();
  expect(rejected.status).toBe(400);
  const message = await rejected.text();
  expect(message).toContain("rejected");
  expect(message).not.toContain(key);
  expect(await keyStatus(owner)).toEqual(success);
  expect((await run()).status).toBe(429);
});
