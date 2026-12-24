import { createServer, type RequestOptions, type Server } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Browser } from "playwright";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { launch, Visitor } from "@/lib/browser";
import { isPublic } from "@/lib/guard";
import { makeCrowd } from "@/lib/personas";

const net = vi.hoisted(() => ({ files: 0, reached: [] as string[] }));

vi.mock("node:dns/promises", async (original) => ({
  ...(await original<typeof import("node:dns/promises")>()),
  lookup: async () => [{ address: "93.184.216.34", family: 4 }],
}));
vi.mock("node:http", async (original) => {
  const actual = await original<typeof import("node:http")>();
  return {
    ...actual,
    request(options: RequestOptions, callback: Parameters<typeof actual.request>[2]) {
      if (options.host !== "93.184.216.34") return actual.request(options, callback);
      net.reached.push(`${options.port}${options.path}`);
      return actual.request({ ...options, host: "127.0.0.1", port: net.files }, callback);
    },
  };
});
vi.mock("node:net", async (original) => {
  const actual = await original<typeof import("node:net")>();
  return {
    ...actual,
    connect(port: number, host: string, ready: () => void) {
      if (host !== "93.184.216.34") return actual.connect(port, host, ready);
      net.reached.push(`${port} tunnel`);
      return actual.connect(net.files, "127.0.0.1", ready);
    },
  };
});

const port = Number(process.env.TEST_PORT ?? 3091) + 110;
const home = `http://127.0.0.1:${port}`;
const [laptop] = makeCrowd(1);
let browser: Browser, shop: Server, files: Server;

const pages: Record<string, string> = {
  "/parts": `<title>Parts</title>
    <img src="http://files.example/ok.png"><img src="https://files.example/ok.png">
    <img src="http://files.example:8080/a.png"><img src="https://files.example:8443/a.png">
    <script src="http://files.example:8081/a.js"></script>
    <link rel="stylesheet" href="http://files.example:8082/a.css">
    <iframe src="http://files.example:8083/"></iframe>
    <script>
      fetch("http://files.example:8084/", { mode: "no-cors" }).catch(() => {});
      navigator.sendBeacon("http://files.example:8085/", "x");
      new WebSocket("ws://files.example:8086/");
      new WebSocket("wss://files.example:8087/");
    </script>`,
  "/hop": `<title>Hop</title><img src="http://files.example/hop">`,
};

beforeAll(async () => {
  vi.stubEnv("PRACTICE_HOSTS", `127.0.0.1:${port}`);
  shop = createServer((request, response) => {
    if (request.url === "/leave")
      return void response.writeHead(302, { location: "http://files.example:8088/" }).end();
    response.setHeader("content-type", "text/html");
    response.end(pages[request.url ?? ""] ?? "<title>Shop</title>");
  }).listen(port, "127.0.0.1");
  files = createServer((request, response) =>
    request.url === "/hop"
      ? response.writeHead(302, { location: "http://files.example:8089/hopped" }).end()
      : response.end("ok"),
  ).listen(0, "127.0.0.1");
  await Promise.all([once(shop, "listening"), once(files, "listening")]);
  net.files = (files.address() as AddressInfo).port;
  browser = await launch();
});
beforeEach(() => {
  vi.stubEnv("PRACTICE_HOSTS", `127.0.0.1:${port}`);
  net.reached.length = 0;
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await browser.close();
  shop.close();
  files.close();
});

async function visit(path: string) {
  const visitor = await Visitor.enter(browser, new URL(path, home), laptop);
  await visitor.open().catch(() => {});
  await new Promise((done) => setTimeout(done, 1500));
  await visitor.leave();
}

test("everything a page loads comes from ports 80 and 443 only", async () => {
  await visit("/parts");
  expect([...new Set(net.reached)].sort()).toEqual(["443 tunnel", "80/ok.png"]);
});

test("a file that redirects to an unusual port is not followed", async () => {
  await visit("/hop");
  expect(net.reached).toEqual(["80/hop"]);
});

test("a page that redirects to an unusual port is not followed", async () => {
  await visit("/leave");
  expect(net.reached).toEqual([]);
});

test("only a local practice site may use an unusual port", async () => {
  for (const address of ["http://8.8.8.8", "https://8.8.8.8", "http://8.8.8.8:443"])
    expect(await isPublic(new URL(address)), address).toBe(true);
  for (const address of ["http://8.8.8.8:8080", "https://8.8.8.8:22", "https://8.8.8.8:8443"])
    expect(await isPublic(new URL(address)), address).toBe(false);
  vi.stubEnv("PRACTICE_HOSTS", "8.8.8.8:8080");
  expect(await isPublic(new URL("http://8.8.8.8:8080"))).toBe(true);
  expect(await isPublic(new URL("http://8.8.8.8:8081"))).toBe(false);
  vi.stubEnv("VERCEL", "1");
  expect(await isPublic(new URL("http://8.8.8.8:8080"))).toBe(false);
});
