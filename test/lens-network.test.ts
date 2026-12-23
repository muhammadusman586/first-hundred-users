import type { Browser } from "playwright";
import { createServer, type Server } from "node:http";
import type { Socket } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { launch, Visitor } from "@/lib/browser";
import { isPublic } from "@/lib/guard";
import { makeCrowd } from "@/lib/personas";

let browser: Browser, trap: Server, secret: Server, secret6: Server | undefined;
let reached = 0;
const port = Number(process.env.TEST_PORT ?? 3091) + 20;
const secretPort = port + 1;
const trapUrl = `http://127.0.0.1:${port}`;
const [laptop, , , keyboard] = makeCrowd(4);

const watch = (server: Server) =>
  server.on("connection", (socket: Socket) => {
    reached++;
    socket.on("error", () => {});
  });
const pages: Record<string, () => string> = {
  "/frame": () =>
    `<title>Frame</title><iframe src="http://127.0.0.1:${secretPort}/f"></iframe><iframe src="http://localhost:${secretPort}/f"></iframe>`,
  "/socket": () =>
    `<title>Socket</title><script>for (const h of ["127.0.0.1","localhost","[::1]","0.0.0.0","2130706433","127.1"]) { try { new WebSocket("ws://"+h+":${secretPort}/") } catch {} }</script>`,
  "/spellings": () =>
    `<title>Spellings</title>${["127.0.0.1", "localhost", "[::1]", "0.0.0.0", "2130706433", "127.1", "0x7f.0.0.1", "0177.0.0.1", "[::ffff:127.0.0.1]", "[::ffff:7f00:1]", "[0:0:0:0:0:ffff:7f00:1]", "foo.localhost", "localhost.", "127.0.0.1."].map((h) => `<img src="http://${h}:${secretPort}/i">`).join("")}`,
  "/meta": () =>
    `<title>Meta</title><meta http-equiv="refresh" content="0;url=http://127.0.0.1:${secretPort}/m">`,
  "/post": () =>
    `<title>Post</title><form id="f" method="post" action="http://127.0.0.1:${secretPort}/x"><input name="a" value="b"></form><script>document.getElementById("f").submit()</script>`,
  "/fetch": () =>
    `<title>Fetch</title><script>for (const h of ["127.0.0.1","localhost","[::1]"]) { fetch("http://"+h+":${secretPort}/x",{mode:"no-cors"}).catch(()=>{}); navigator.sendBeacon("http://"+h+":${secretPort}/b","x"); }</script>`,
  "/worker": () =>
    `<title>Worker</title><script>const b=new Blob(["fetch('http://127.0.0.1:${secretPort}/w',{mode:'no-cors'});importScripts('http://127.0.0.1:${secretPort}/s.js')"]);new Worker(URL.createObjectURL(b))</script>`,
  "/css": () =>
    `<title>Css</title><link rel="stylesheet" href="http://127.0.0.1:${secretPort}/s.css"><style>@import url(http://localhost:${secretPort}/i.css);body{background:url(http://[::1]:${secretPort}/b.png)}</style>`,
  "/redirect-start": () => `<title>never</title>`,
};

beforeAll(async () => {
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port}`;
  browser = await launch();
  secret = createServer((_, res) => res.end("secret")).listen(secretPort, "127.0.0.1");
  watch(secret);
  secret6 = createServer((_, res) => res.end("secret")).listen(secretPort, "::1");
  watch(secret6);
  secret6.on("error", () => {
    secret6 = undefined;
  });
  trap = createServer((request, response) => {
    const url = new URL(request.url ?? "/", trapUrl);
    if (url.pathname === "/jump")
      return void response
        .writeHead(302, { location: `http://127.0.0.1:${secretPort}/jumped` })
        .end();
    if (url.pathname === "/jump-start")
      return void response
        .writeHead(302, { location: `http://localhost:${secretPort}/jumped` })
        .end();
    response.setHeader("content-type", "text/html");
    response.end(pages[url.pathname]?.() ?? `<title>Home</title><a href="/jump">Jump</a>`);
  }).listen(port, "127.0.0.1");
});
afterAll(async () => {
  await browser.close();
  [trap, secret, secret6].forEach((s) => s?.close());
});
beforeEach(() => {
  reached = 0;
});

const quiet = (ms = 1500) => new Promise((done) => setTimeout(done, ms));

async function visit(path: string, who = laptop) {
  const v = await Visitor.enter(browser, new URL(`${trapUrl}${path}`), who);
  await v.open().catch(() => {});
  await quiet();
  return v;
}

for (const [name, path] of [
  ["a frame", "/frame"],
  ["a web socket", "/socket"],
  ["odd spellings of this computer", "/spellings"],
  ["a meta refresh", "/meta"],
  ["a form posted by script", "/post"],
  ["fetch and beacons", "/fetch"],
  ["a web worker", "/worker"],
  ["style sheets", "/css"],
] as const) {
  test(`${name} cannot reach a private machine`, async () => {
    const v = await visit(path);
    await v.look().catch(() => {});
    expect(reached).toBe(0);
    await v.leave();
  });
}

test("a redirect on the very first page cannot reach a private machine", async () => {
  const v = await Visitor.enter(browser, new URL(`${trapUrl}/jump-start`), laptop);
  await v.open().catch(() => {});
  await quiet();
  expect(reached).toBe(0);
  await v.leave();
});

test("a keyboard visitor following a redirecting link cannot reach a private machine", async () => {
  const v = await visit("/", keyboard);
  const link = (await v.look()).things.find((t) => t.text === "Jump");
  await v.act("click", link, "");
  await quiet();
  expect(reached).toBe(0);
  await v.leave();
});

test("more spellings of private addresses are closed", async () => {
  const closed = [
    "http://[::ffff:0:7f00:1]",
    "http://[64:ff9b::7f00:1]",
    "http://[0:0:0:0:0:0:0:1]",
    "http://[::ffff:a00:1]",
    "http://[fd00:ec2::254]",
    "http://[fe80::1]",
    "http://100.100.100.200",
    "http://192.0.0.192",
    "http://198.19.255.255",
    "http://255.255.255.255",
    "http://0",
    "http://0.0.0.0",
    "http://[::]",
    "http://localhost.",
    "http://LOCALHOST",
    "http://127.0.0.1.",
    "http://foo.localhost",
    "http://[::ffff:169.254.169.254]",
  ];
  for (const u of closed) expect(await isPublic(new URL(u)), u).toBe(false);
});

test("a name that answers with a public and a private address is closed", async () => {
  expect(await isPublic(new URL("http://localtest.me"))).toBe(false);
  expect(await isPublic(new URL("http://127.0.0.1.nip.io"))).toBe(false);
});

test("the watcher on the private server does see a direct connection", async () => {
  const { connect } = await import("node:net");
  await new Promise<void>((done) => {
    const s = connect(secretPort, "127.0.0.1", () => {
      s.destroy();
      done();
    });
  });
  await quiet(200);
  expect(reached).toBeGreaterThan(0);
});
