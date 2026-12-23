import type { Browser } from "playwright";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { launch, Visitor } from "@/lib/browser";
import { makeCrowd } from "@/lib/personas";

let browser: Browser, site: Server;
const port = Number(process.env.TEST_PORT ?? 3091) + 30;
const base = `http://127.0.0.1:${port}`;
const laptop = makeCrowd(4)[0];

beforeAll(async () => {
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port}`;
  browser = await launch();
  site = createServer((request, response) => {
    if (request.url === "/redirect")
      return void response.writeHead(302, { location: `http://localhost:${port}/` }).end();
    response.setHeader("content-type", "text/html");
    response.end(`<title>Home</title><h1>Welcome</h1><a href="/next">Next</a>`);
  }).listen(port, "127.0.0.1");
});
afterAll(async () => {
  await browser.close();
  site.close();
});

test("going back from the first page does not leave the site on a blank page", async () => {
  const visitor = await Visitor.enter(browser, new URL(`${base}/`), laptop);
  await visitor.open();
  await visitor.act("back", undefined, "");
  const view = await visitor.look();
  expect(view.url).toBe(`${base}/`);
  await visitor.leave();
});

test("an initial redirect cannot change which site owns the visit", async () => {
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port},localhost:${port}`;
  const visitor = await Visitor.enter(browser, new URL(base + "/redirect"), laptop);
  try {
    await expect(visitor.open()).rejects.toThrow("redirected to another site");
  } finally {
    await visitor.leave();
  }
});
