import { auth } from "@clerk/nextjs/server";
import { randomBytes } from "node:crypto";
import { createServer, type RequestOptions } from "node:http";
import { once } from "node:events";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { instructions, requireProof } from "@/lib/siteProof";
import { POST as check } from "@/app/api/site-proof/route";
import { POST as create } from "@/app/api/runs/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { POST as retry } from "@/app/api/runs/[id]/retry/route";
import { db } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { seedKey } from "./key-fixture";

const net = vi.hoisted(() => ({
  port: Number(process.env.TEST_PORT ?? 3091) + 95,
  txt: vi.fn<(name: string) => Promise<string[][]>>(),
  requests: [] as RequestOptions[],
}));

vi.mock("node:dns/promises", async (original) => {
  const actual = await original<typeof import("node:dns/promises")>();
  return {
    ...actual,
    lookup: async (host: string) =>
      host === "mixed.example"
        ? [
            { address: "93.184.216.34", family: 4 },
            { address: "10.1.2.3", family: 4 },
          ]
        : [{ address: host === "www.example.com" ? "93.184.216.35" : "93.184.216.34", family: 4 }],
    Resolver: class {
      resolveTxt = net.txt;
    },
  };
});
vi.mock("node:http", async (original) => {
  const actual = await original<typeof import("node:http")>();
  return {
    ...actual,
    request(options: RequestOptions, callback: Parameters<typeof actual.request>[2]) {
      net.requests.push(options);
      return actual.request({ ...options, hostname: "127.0.0.1", port: net.port }, callback);
    },
  };
});
vi.mock("node:https", async (original) => {
  const actual = await original<typeof import("node:https")>();
  const http = await import("node:http");
  return { ...actual, request: http.request };
});

const owner = "user_site_proof";
const url = new URL("https://shop.example/basket?private=on");
const input = { url: url.href, goal: "Find delivery", crowd: 5, maySubmit: false, allowed: true };
const request = (body: unknown) =>
  new Request("http://localhost/api/runs", { method: "POST", body: JSON.stringify(body) });
let status = 404;
let body = "";
const heads: Array<number | string> = [];
const server = createServer((req, res) => {
  if (req.method === "HEAD") {
    const result = heads.shift() ?? 200;
    if (result === 0) return;
    if (typeof result === "string") res.writeHead(302, { location: result });
    else res.writeHead(result);
    res.end();
    return;
  }
  if (status === 0) return;
  res.writeHead(status, { location: "https://other.example/" });
  res.end(body);
});

beforeAll(async () => {
  server.listen(net.port, "127.0.0.1");
  await once(server, "listening");
});
beforeEach(() => {
  vi.mocked(auth).mockResolvedValue({ userId: owner } as Awaited<ReturnType<typeof auth>>);
  vi.stubEnv("PRACTICE_HOSTS", "");
  vi.stubEnv("KEY_SECRET", randomBytes(32).toString("hex"));
  net.txt.mockReset().mockResolvedValue([]);
  heads.length = 0;
  net.requests.length = 0;
  status = 404;
  body = "";
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => server.close());

test("codes are scoped to the account, protocol, hostname and effective port", async () => {
  const { code } = instructions(owner, url);
  expect(instructions(owner, new URL("/other", url)).code).toBe(code);
  net.txt.mockResolvedValue([[code.slice(0, 10), code.slice(10)]]);
  expect(await requireProof(owner, url)).toBeUndefined();
  expect(net.txt).toHaveBeenCalledWith("_fhu.shop.example");
  expect(net.requests.map((r) => r.method)).toEqual(["HEAD"]);
  expect((await requireProof("user_other", url))?.status).toBe(428);
  for (const host of ["example", "www.shop.example", "shop.example:80"]) {
    const other = new URL("https://" + host);
    expect((await requireProof(owner, other))?.status).toBe(428);
  }
  expect(instructions(owner, new URL("http://shop.example:443")).code).not.toBe(code);
});

test("a fixed file is fetched from the checked address with the original Host and TLS name", async () => {
  status = 200;
  body = instructions(owner, url).code + "\n";
  expect((await check(request({ url: url.href }))).status).toBe(200);
  expect(net.requests[0]).toMatchObject({
    hostname: "93.184.216.34",
    port: 443,
    servername: "shop.example",
    headers: { host: url.host },
    path: "/.well-known/first-hundred-users.txt",
    agent: false,
  });
  const wrong = await requireProof("other", url);
  expect((await wrong?.json()).error).toContain("doesn’t match");
});

test.each([
  [302, "redirects"],
  [404, "haven’t found"],
  [503, "couldn’t reach"],
  [0, "couldn’t reach"],
  [200, "doesn’t match"],
] as const)("file status %i cannot prove a site", async (s, reason) => {
  status = s;
  body = instructions(owner, url).code + " ".repeat(4097);
  net.txt.mockRejectedValue(new Error("No DNS entry"));
  const response = await check(request({ url: url.href, verified: true }));
  expect(response.status).toBe(428);
  const result = await response.json();
  expect(result.error).toContain(reason);
  expect(result.error).toContain("DNS");
  expect(net.requests).toHaveLength(1);
});

test("private, mixed and hosted practice addresses never receive a verification request", async () => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:5566,shop.example");
  expect(await requireProof(owner, new URL("http://127.0.0.1:5566"))).toBeUndefined();
  vi.stubEnv("VERCEL", "1");
  for (const address of [
    "https://127.0.0.1",
    "https://[::1]",
    "https://[::ffff:7f00:1]",
    "https://169.254.169.254",
    "https://mixed.example",
  ]) {
    expect((await requireProof(owner, new URL(address)))?.status).toBe(400);
  }
  expect(net.requests).toHaveLength(0);
  expect(net.txt).not.toHaveBeenCalled();
  expect((await requireProof(owner, url))?.status).toBe(428);
});

test.each(["new", "again", "retry"])("%s checks fresh proof before every start", async (kind) => {
  await seedKey(owner);
  const original = await startRun(owner, input);
  try {
    await db().query("update runs set status = 'done' where id = $1", [original.id]);
    const visit = (
      await db().query(
        "update visits set status = 'left' where run_id = $1 and seat = 4 returning id",
        [original.id],
      )
    ).rows[0].id;
    const issue = (
      await db().query(
        "insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped) values ($1,1,'Add','Hidden','Show','/',$2,1,1) returning id",
        [original.id, JSON.stringify([{ visit, n: 1 }])],
      )
    ).rows[0].id;
    const context = { params: Promise.resolve({ id: original.id }) };
    const start = () =>
      kind === "new"
        ? create(request({ ...input, verified: true }))
        : kind === "again"
          ? again(request({}), context)
          : retry(request({ issue, visit, change: "hands" }), context);
    net.txt.mockResolvedValue([[instructions("other", url).code]]);
    expect((await start()).status).toBe(428);
    net.txt.mockResolvedValue([[instructions(owner, url).code]]);
    heads.push("https://www.shop.example/");
    const denied = await start();
    expect(denied.status).toBe(400);
    expect(await denied.json()).toEqual({
      error: "This address sends visitors to https://www.shop.example. Use that address instead.",
      redirectUrl: "https://www.shop.example",
    });
    const ok = await start();
    expect(ok.status).toBe(201);
    await db().query("delete from runs where id = $1", [(await ok.json()).id]);
    net.txt.mockResolvedValue([]);
    expect((await start()).status).toBe(428);
  } finally {
    await db().query("delete from runs where owner_id = $1 and url = $2", [owner, url.href]);
    await db().query("delete from api_keys where owner_id = $1", [owner]);
    await db().query("delete from site_visits where site = 'shop.example'");
  }
});

test.each([
  ["https://example.com", "https://www.example.com"],
  ["http://example.com", "https://example.com"],
  ["https://example.com", "https://example.com:80"],
])("a redirect from %s to %s needs separate proof", async (from, to) => {
  const start = new URL("/shop?q=a#item", from);
  net.txt.mockResolvedValue([[instructions(owner, start).code]]);
  heads.push("/local", to);
  const response = await requireProof(owner, start);
  expect(await response?.json()).toEqual({
    error: `This address sends visitors to ${to}. Use that address instead.`,
    redirectUrl: to,
  });
  expect(net.txt).not.toHaveBeenCalled();
  expect(net.requests.map((r) => r.path)).toEqual(["/shop?q=a", "/local", "/"]);
  for (const req of net.requests) expect(req).toMatchObject({ method: "HEAD", agent: false });
  expect(net.requests.map((req) => req.hostname)).toEqual([
    "93.184.216.34",
    "93.184.216.34",
    new URL(to).hostname === "www.example.com" ? "93.184.216.35" : "93.184.216.34",
  ]);
  expect(net.requests.at(-1)?.headers).toMatchObject({ host: new URL(to).host });
  expect((await requireProof(owner, new URL(to)))?.status).toBe(428);
});

test.each([
  "http://127.0.0.1:5612",
  "https://mixed.example",
  "http://169.254.169.254",
  "https://[::1]",
  "file:///tmp/test",
  "https://a:b@shop.example",
])("never connect to unsafe redirect %s", async (location) => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:5612");
  heads.push(location);
  const denied = await requireProof(owner, url);
  expect(denied?.status).toBe(400);
  expect(await denied?.json()).toEqual({ error: expect.stringContaining("redirects") });
  expect(net.requests).toHaveLength(1);
  expect(net.txt).not.toHaveBeenCalled();
});

test("redirect loops stop before the same page is requested twice", async () => {
  heads.push("/next", url.href + "#fragment");
  expect((await (await requireProof(owner, url))?.json()).error).toContain("loop");
  expect(net.requests).toHaveLength(2);
  heads.push("/1", "/2", "/3", "/4", "/5");
  expect((await (await requireProof(owner, url))?.json()).error).toContain("Too many");
  expect(net.requests).toHaveLength(7);
});

test.each([0, 403, 405, 503])(
  "a slow or refused probe (%i) still checks ownership",
  async (status) => {
    heads.push(status);
    net.txt.mockResolvedValue([[instructions(owner, url).code]]);
    expect(await requireProof(owner, url)).toBeUndefined();
    expect(net.txt).toHaveBeenCalledOnce();
    heads.push(405);
    net.txt.mockResolvedValue([]);
    expect((await requireProof(owner, url))?.status).toBe(428);
  },
);

test("an unusual port is refused before anything is requested or stored", async () => {
  await seedKey(owner);
  const odd = "https://shop.example:8443/";
  for (const answer of [
    await check(request({ url: odd })),
    await create(request({ ...input, url: odd })),
  ]) {
    expect(answer.status).toBe(400);
    expect(await answer.json()).toEqual({
      error: "Visitors can only use the normal web ports, 80 and 443. This address uses port 8443.",
    });
  }
  const local = await requireProof(owner, new URL("http://127.0.0.1:3061"));
  expect((await local?.json()).error).toContain("public internet");
  expect(net.requests).toHaveLength(0);
  expect(net.txt).not.toHaveBeenCalled();
  await db().query("delete from api_keys where owner_id = $1", [owner]);
});

test("a redirect to an unusual port is never followed", async () => {
  heads.push("https://shop.example:8443/");
  const denied = await requireProof(owner, url);
  expect(denied?.status).toBe(400);
  expect((await denied?.json()).error).toContain("redirects to port 8443");
  expect(net.requests).toHaveLength(1);
});
