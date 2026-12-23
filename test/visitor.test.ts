import type { ChildProcess } from "node:child_process";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { serve } from "../fixtures/serve";
import { POST as stopRun } from "@/app/api/runs/[id]/stop/route";
import { db, rows } from "@/lib/db";
import { removeKey } from "@/lib/keys";
import { startRun } from "@/lib/runs";
import { dropShots } from "@/lib/shots";
import { claim } from "@/worker/crowd";
import { host } from "@/worker/host";
import { create, fake } from "./lens-fake";
import { seedKey } from "./key-fixture";

const wire = vi.hoisted(() => ({
  sent: [] as unknown[],
  bend: undefined as ((reply: { value?: unknown }) => unknown) | undefined,
}));
vi.mock("node:child_process", async (original) => {
  const real = await original<typeof import("node:child_process")>();
  const fork = (...given: Parameters<typeof real.fork>) => {
    const child: ChildProcess = real.fork(...given);
    const send = child.send.bind(child) as (...message: unknown[]) => boolean;
    child.send = ((...message: unknown[]) => {
      wire.sent.push(message[0]);
      return send(...message);
    }) as typeof child.send;
    const emit = child.emit.bind(child) as (...event: unknown[]) => boolean;
    child.emit = ((...event: unknown[]) =>
      event[0] === "message" && wire.bend
        ? emit("message", wire.bend(event[1] as { value?: unknown }))
        : emit(...event)) as typeof child.emit;
    return child;
  };
  return { ...real, fork };
});

const port = Number(process.env.TEST_PORT ?? 3091) + 90;
const url = `http://127.0.0.1:${port}`;
const goal = "Order a box of mangoes.";
const owner = "user_test";
const allowed = ["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "TZ"].concat(
  ["PLAYWRIGHT_BROWSERS_PATH", "PRACTICE_HOSTS"],
  ["NODE_CHANNEL_FD", "NODE_CHANNEL_SERIALIZATION_MODE", "NODE_UNIQUE_ID"],
);
let shop: Server, model: Server;
let dropped = 0;
const wander = fake.choose;

async function until<T>(read: () => T | Promise<T>, ms = 20000) {
  for (const end = Date.now() + ms; ;) {
    const found = await read();
    if (found) return found;
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((done) => setTimeout(done, 50));
  }
}

const visitors = (parent: number) =>
  execFileSync("ps", ["-axww", "-o", "pid=,ppid=,command="])
    .toString()
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, from, ...command]) => +from === parent && command.join(" ").includes("visitor.ts"))
    .map(([pid]) => Number(pid));

const oneVisitor = (parent: number) => until(() => visitors(parent)[0]);

const environment = (pid: number) =>
  process.platform === "linux"
    ? readFileSync(`/proc/${pid}/environ`, "utf8")
    : execFileSync("ps", ["eww", "-o", "command=", "-p", `${pid}`]).toString();

const alive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const steps = async (visit: string) =>
  (await rows("select 1 from steps where visit_id = $1", [visit])).length;
const state = async (visit: string) =>
  (
    await rows<{ status: string; attempts: number }>(
      "select status, attempts from visits where id = $1",
      [visit],
    )
  )[0];
const start = (crowd: number) => startRun(owner, { url, goal, crowd, maySubmit: true });

beforeAll(async () => {
  vi.stubEnv("PRACTICE_HOSTS", `127.0.0.1:${port}`);
  vi.stubEnv("OPENAI_BASE_URL", `http://127.0.0.1:${port + 1}/v1`);
  vi.stubEnv("KEY_SECRET", randomBytes(32).toString("hex"));
  shop = await serve(false, port);
  model = createServer(async (request, response) => {
    let text = "";
    for await (const part of request) text += part;
    response.on("close", () => response.writableEnded || dropped++);
    const { usage, output_text } = await create(JSON.parse(text));
    if (response.destroyed) return;
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        object: "response",
        usage,
        output: [
          {
            type: "message",
            role: "assistant",
            content: [{ type: "output_text", text: output_text }],
          },
        ],
      }),
    );
  }).listen(port + 1, "127.0.0.1");
  await once(model, "listening");
});
beforeEach(async () => {
  Object.assign(fake, { calls: 0, delay: 0, broken: false });
  const done = { action: "finished", ref: null, text: null, thought: "Your order is placed" };
  fake.choose = (screen, n) => (screen.includes("Page title: Basket") ? done : wander(screen, n));
  wire.sent = [];
  wire.bend = undefined;
  dropped = 0;
  await db().query("delete from runs");
  await seedKey();
});
afterAll(async () => {
  fake.choose = wander;
  const runs = await rows<{ id: string }>("select id from runs");
  await Promise.all(runs.map((run) => dropShots(run.id)));
  await db().query("delete from runs");
  shop.close();
  model.close();
  await removeKey(owner);
  await db().end();
  vi.unstubAllEnvs();
});

test("a real visitor process holds none of the worker's secrets, and still finishes its visit", async () => {
  const secrets = {
    DATABASE_URL: process.env.DATABASE_URL!,
    KEY_SECRET: process.env.KEY_SECRET!,
    OPENAI_API_KEY: "made-up-openai",
    CLERK_SECRET_KEY: "made-up-clerk",
  };
  fake.delay = 100;
  const run = await start(1);
  const worker = spawn(process.execPath, ["--import", "tsx", "src/worker/main.ts"], {
    env: { ...process.env, ...secrets },
    stdio: "ignore",
  });
  const ended = once(worker, "exit");
  try {
    const status = async () =>
      (await rows<{ status: string }>("select status from visits where run_id = $1", [run.id]))[0]
        .status;
    await until(async () => (await status()) === "visiting");
    const pid = await oneVisitor(worker.pid!);
    const parent = environment(worker.pid!);
    const seen = environment(pid);
    for (const [name, value] of Object.entries(secrets)) {
      expect(parent).toContain(`${name}=${value}`);
      expect(seen).not.toContain(`${name}=`);
      expect(seen).not.toContain(value);
    }
    expect(seen).toContain("PATH=");
    const names = [...seen.matchAll(/(?:^|[\s\0])([A-Z][A-Z0-9_]*)=/g)].map((found) => found[1]);
    expect(names.filter((name) => !allowed.includes(name))).toEqual([]);
    await until(async () => (await status()) === "reached");

    fake.delay = 1000;
    await start(1);
    const next = await oneVisitor(worker.pid!);
    worker.kill("SIGTERM");
    expect((await ended)[0]).toBe(0);
    await until(() => !alive(next));
  } finally {
    worker.kill("SIGKILL");
  }
});

test("the visitor process is never told the key, the database address or whose visit it is", async () => {
  await start(1);
  const job = (await claim())!;
  await host(job);
  expect((await state(job.id)).status).toBe("reached");
  const said = JSON.stringify(wire.sent);
  expect(said).toContain(url);
  expect(said).toContain("click");
  for (const secret of [
    "synthetic-test",
    process.env.KEY_SECRET!,
    process.env.DATABASE_URL!,
    owner,
  ])
    expect(said).not.toContain(secret);
});

test.each(["SIGKILL", "SIGSTOP"] as const)(
  "a visitor process lost to %s goes back in the queue and leaves the others alone",
  async (signal) => {
    fake.delay = 300;
    await start(2);
    const [first, second] = [(await claim())!, (await claim())!];
    const losing = host(first, 6000);
    const pid = await oneVisitor(process.pid);
    const other = host(second);
    await until(() => steps(first.id));
    process.kill(pid, signal);
    await Promise.all([losing, other]);
    expect(await state(first.id)).toEqual({ status: "waiting", attempts: 1 });
    expect(await state(second.id)).toEqual({ status: "reached", attempts: 1 });
    expect(alive(pid)).toBe(false);
    fake.delay = 0;
    const again = (await claim())!;
    expect(again).toMatchObject({ id: first.id, attempts: 2 });
    await host(again);
    expect((await state(first.id)).status).toBe("reached");
  },
);

test.each([
  [
    "a stop",
    (run: string) =>
      stopRun(new Request("http://localhost/api", { method: "POST" }), {
        params: Promise.resolve({ id: run }),
      }),
    "stopped",
  ],
  ["removing the key", () => removeKey(owner), "stopped"],
  [
    "a lost lease",
    (run: string) =>
      db().query("update visits set lease_until = now() - interval '1 second' where run_id = $1", [
        run,
      ]),
    "visiting",
  ],
] as const)("%s mid-visit ends the OpenAI request and the browser", async (_, act, status) => {
  fake.delay = 15000;
  const run = await start(1);
  const job = (await claim())!;
  const walking = host(job);
  const pid = await oneVisitor(process.pid);
  await until(() => fake.calls === 1);
  await act(run.id);
  const from = Date.now();
  await walking;
  expect(Date.now() - from).toBeLessThan(6000);
  await until(() => dropped === 1);
  expect(alive(pid)).toBe(false);
  expect(fake.calls).toBe(1);
  expect(await steps(job.id)).toBe(0);
  expect(await state(job.id)).toEqual({ status, attempts: 1 });
});

test("a reply that is not a real screen is refused before OpenAI or the database sees it", async () => {
  await start(1);
  const job = (await claim())!;
  wire.bend = (reply) =>
    reply.value ? { ...reply, value: { ...reply.value, image: Buffer.from("<script>") } } : reply;
  await host(job);
  expect(fake.calls).toBe(0);
  expect(await steps(job.id)).toBe(0);
  expect(await state(job.id)).toEqual({ status: "waiting", attempts: 1 });
});
