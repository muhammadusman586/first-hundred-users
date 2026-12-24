import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { DELETE } from "@/app/api/runs/[id]/route";
import { POST as stop } from "@/app/api/runs/[id]/stop/route";
import { Crowd } from "@/components/Crowd";
import { closeAccount } from "@/lib/closed";
import { db, rows } from "@/lib/db";
import * as ai from "@/lib/openai";
import { generate } from "@/lib/provider";
import { startRun } from "@/lib/runs";
import { snapshot } from "@/lib/views";
import { wrapUp } from "@/worker/crowd";
import { seedKey } from "./key-fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const port = Number(process.env.TEST_PORT ?? 3091) + 80;
const waiting: ServerResponse[] = [];
let asked = 0;
let dropped = 0;
const server = createServer((request, response) => {
  request.resume();
  asked++;
  waiting.push(response);
  response.on("close", () => {
    if (!response.writableFinished) dropped++;
  });
});
function answer(title: string, at = 0) {
  const response = waiting.splice(at, 1)[0];
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      object: "response",
      usage: { input_tokens: 1000, output_tokens: 100 },
      output: [
        {
          type: "message",
          role: "assistant",
          content: [
            {
              type: "output_text",
              text: JSON.stringify({ issues: [{ title, why: "", fix: "", snags: ["s1"] }] }),
            },
          ],
        },
      ],
    }),
  );
}
const work = () =>
  spawn("node_modules/.bin/tsx", ["src/worker/main.ts"], { detached: true, stdio: "ignore" });
const kill = (worker: ReturnType<typeof work>) => process.kill(-worker.pid!, "SIGKILL");
const until = (check: () => unknown) =>
  vi.waitFor(async () => expect(await check()).toBeTruthy(), { timeout: 15_000, interval: 50 });

async function finished() {
  const { id } = await startRun("user_test", {
    url: "https://example.com",
    goal: "Find a price",
    crowd: 5,
    maySubmit: false,
  });
  await db().query("update visits set status = 'left', last_page = '/' where run_id = $1", [id]);
  await db().query(
    "insert into steps (visit_id, n, page, title, thought, patience, action, snag, snag_kind) select id, 1, '/', 'Shop', 'Hm', 2, 'leave', 'No price', 'missing' from visits where run_id = $1",
    [id],
  );
  return id;
}
const look = async (id: string) =>
  (
    await rows<{ status: string; problem: string | null; tries: number; cost: number }>(
      "select status, problem, grouping_attempts as tries, cost from runs where id = $1",
      [id],
    )
  )[0];
const titles = async (id: string) =>
  (await rows<{ title: string }>("select title from issues where run_id = $1", [id])).map(
    (issue) => issue.title,
  );
const lapse = (id: string) =>
  db().query("update runs set lease_until = now() - interval '1 second' where id = $1", [id]);
const send = (action: typeof stop, id: string, method: string, query = "") =>
  action(new Request(`http://localhost/api/runs/${id}${query}`, { method }), {
    params: Promise.resolve({ id }),
  });

beforeAll(async () => {
  vi.stubEnv("OPENAI_BASE_URL", `http://127.0.0.1:${port}/v1`);
  await seedKey();
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
});
beforeEach(async () => {
  waiting.length = asked = dropped = 0;
  await db().query("delete from runs");
});
afterAll(async () => {
  server.closeAllConnections();
  server.close();
  await db().query("delete from runs");
  await db().end();
  vi.unstubAllEnvs();
});

test("a worker killed while summing up is replaced, and the visitors do not go again", async () => {
  const id = await finished();
  const before = await rows("select * from visits where run_id = $1 order by seat", [id]);
  const first = work();
  await until(() => asked === 1).finally(() => kill(first));
  await until(() => dropped === 1);
  expect(await look(id)).toMatchObject({ status: "reading", tries: 1 });
  waiting.length = 0;
  await lapse(id);
  const second = work();
  try {
    await until(() => asked === 2);
    answer("Price is hidden");
    await until(async () => (await look(id)).status === "done");
  } finally {
    kill(second);
  }
  expect(await titles(id)).toEqual(["Price is hidden"]);
  expect(await rows("select * from visits where run_id = $1 order by seat", [id])).toEqual(before);
});

test("a summary may take four minutes before the request is given up", async () => {
  const id = await finished();
  const ask = vi.spyOn(ai, "ask").mockImplementationOnce(async (source) => ({
    cost: await generate(source, async (client) => client.timeout),
    answer: { issues: [] },
  }));
  try {
    await wrapUp();
    expect((await ask.mock.results[0].value).cost).toBe(240_000);
  } finally {
    ask.mockRestore();
  }
  expect((await look(id)).status).toBe("done");
});

test("a slow summary does not hold up the next visit", async () => {
  const id = await finished();
  const worker = work();
  try {
    await until(() => asked === 1);
    const next = await startRun("user_test", {
      url: "http://127.0.0.1",
      goal: "Look around",
      crowd: 1,
      maySubmit: false,
    });
    await until(
      async () =>
        (await rows("select 1 from visits where run_id = $1 and attempts > 0", [next.id]))[0],
    );
    expect((await look(id)).status).toBe("reading");
  } finally {
    kill(worker);
  }
});

test("after three cut-off tries the visit ends with a message and OpenAI is not asked again", async () => {
  const id = await finished();
  await db().query("update runs set status = 'reading', grouping_attempts = 3 where id = $1", [id]);
  await lapse(id);
  await wrapUp();
  expect(await look(id)).toMatchObject({
    status: "failed",
    problem: "Summing up this visit was cut off three times. The visitor replays are saved.",
  });
  expect(asked).toBe(0);
});

test("a visit on Reading that nobody holds is picked up", async () => {
  const id = await finished();
  await db().query("update runs set status = 'reading', lease_until = null where id = $1", [id]);
  const summary = wrapUp();
  await until(() => asked === 1);
  answer("Price is hidden");
  await summary;
  expect((await look(id)).status).toBe("done");
});

test("Stop ends a visit on Reading, cancels the request and keeps the replays", async () => {
  const id = await finished();
  const summary = wrapUp();
  await until(() => asked === 1);
  expect((await send(stop, id, "POST")).status).toBe(204);
  const ended = await look(id);
  expect(ended).toMatchObject({ status: "stopped" });
  expect(ended.problem).toContain("replays are saved");
  await summary;
  await until(() => dropped === 1);
  expect(await look(id)).toEqual(ended);
  expect(await rows("select 1 from steps")).toHaveLength(5);
  expect((await send(DELETE, id, "DELETE")).status).toBe(204);
});

test("sending visitors home a moment too late does not throw the summary away", async () => {
  const id = await finished();
  const summary = wrapUp();
  await until(() => asked === 1);
  expect((await send(stop, id, "POST", "/stop?only=visitors")).status).toBe(204);
  answer("Price is hidden");
  await summary;
  expect((await look(id)).status).toBe("done");
});

test("Delete removes a visit on Reading and the late answer brings nothing back", async () => {
  const id = await finished();
  const summary = wrapUp();
  await until(() => asked === 1);
  expect((await send(DELETE, id, "DELETE")).status).toBe(204);
  await summary;
  await until(() => dropped === 1);
  for (const table of ["runs", "visits", "steps", "issues"])
    expect(await rows(`select 1 from ${table}`)).toEqual([]);
});

test("a slow summary keeps its place while a second worker looks for work", async () => {
  const real = setInterval;
  const quick = vi
    .spyOn(globalThis, "setInterval")
    .mockImplementation(((work: () => void, ms: number) => real(work, ms / 100)) as never);
  const id = await finished();
  const slow = wrapUp();
  await until(() => asked === 1);
  quick.mockRestore();
  for (let round = 0; round < 5; round++) {
    await db().query(
      "update runs set lease_until = now() + interval '600 milliseconds' where id = $1",
      [id],
    );
    await new Promise((done) => setTimeout(done, 700));
    await wrapUp();
  }
  expect(await look(id)).toMatchObject({ status: "reading", tries: 1 });
  answer("Price is hidden");
  await slow;
  expect(asked).toBe(1);
  expect((await look(id)).status).toBe("done");
});

test("a summary that lost touch for a while is still used if nobody took over", async () => {
  const id = await finished();
  const summary = wrapUp();
  await until(() => asked === 1);
  await lapse(id);
  answer("Price is hidden");
  await summary;
  expect(await look(id)).toMatchObject({ status: "done", tries: 1 });
  expect(asked).toBe(1);
});

test.each(["answer", "refusal"])(
  "a late %s from a replaced worker changes nothing",
  async (late) => {
    const id = await finished();
    const old = wrapUp();
    await until(() => asked === 1);
    await db().query(
      "update runs set grouping_attempts = 2, lease_until = now() + interval '1 minute' where id = $1",
      [id],
    );
    if (late === "answer") answer("Old answer");
    else waiting[0].writeHead(400).end("{}");
    await old;
    expect(await look(id)).toMatchObject({ status: "reading", problem: null, tries: 2 });
    expect(await titles(id)).toEqual([]);
  },
);

test("a visit on Reading offers both Stop and Delete", async () => {
  const id = await finished();
  await db().query("update runs set status = 'reading' where id = $1", [id]);
  const html = renderToStaticMarkup(
    createElement(Crowd, { first: (await snapshot("user_test", id))! }),
  );
  expect(html).toMatch(/Stop<\/button>/);
  expect(html).toMatch(/Delete<\/button>/);
  expect(html).not.toContain("Send everyone home");
});

test("closing the account ends a summary that is being written", async () => {
  const id = await finished();
  const summing = wrapUp();
  try {
    await until(() => asked === 1);
    await closeAccount("user_test");
    await until(() => dropped === 1);
    await summing;
    await wrapUp();
  } finally {
    await db().query("delete from closed_accounts where owner_id = 'user_test'");
    await seedKey();
  }
  expect(asked).toBe(1);
  expect(await look(id)).toBeUndefined();
});
