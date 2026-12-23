import type { Browser } from "playwright";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { launch, Visitor } from "@/lib/browser";
import { makeCrowd } from "@/lib/personas";

let browser: Browser, site: Server;
let posts: string[] = [];
let gets: string[] = [];
const port = Number(process.env.TEST_PORT ?? 3091) + 10;
const base = `http://127.0.0.1:${port}`;
const crowd = makeCrowd(4);
const laptop = crowd[0];
const keyboard = crowd[3];

const pages: Record<string, string> = {
  "/post-form": `<title>Post</title><form method="post" action="/order"><label for="n">Name</label><input id="n" type="text" name="name"><label for="a">Address</label><input id="a" type="text" name="address"><button>Place order</button></form>`,
  "/get-form": `<title>Get</title><form method="get" action="/order"><label for="c">Card number</label><input id="c" type="text" name="card"><button>Pay now</button></form>`,
  "/image-form": `<title>Image</title><form method="post" action="/order"><input type="text" name="name" aria-label="Name"><input type="image" alt="Buy" width="80" height="30" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></form>`,
  "/script-button": `<title>Script</title><button onclick="fetch('/order',{method:'POST',body:'x'})">Place order</button>`,
  "/link-order": `<title>Link</title><a href="/order?confirm=1">Confirm and pay</a>`,
};

beforeAll(async () => {
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port}`;
  browser = await launch();
  site = createServer((request, response) => {
    const url = new URL(request.url ?? "/", base);
    if (url.pathname === "/order")
      (request.method === "POST" ? posts : gets).push(url.pathname + url.search);
    response.setHeader("content-type", "text/html");
    response.end(pages[url.pathname] ?? "<title>Done</title>done");
  }).listen(port, "127.0.0.1");
});
afterAll(async () => {
  await browser.close();
  site.close();
});
beforeEach(() => {
  posts = [];
  gets = [];
});

async function open(path: string, who = laptop) {
  const visitor = await Visitor.enter(browser, new URL(`${base}${path}`), who);
  await visitor.open();
  return visitor;
}

const find = async (visitor: Visitor, text: string) =>
  (await visitor.look()).things.find((t) => t.text === text);

test("a button in a post form is held back", async () => {
  const v = await open("/post-form");
  expect((await find(v, "Place order"))?.submits).toBe(true);
  await v.leave();
});

test("a keyboard visitor pressing a text field does not send the form", async () => {
  const v = await open("/post-form", keyboard);
  const field = await find(v, "Name");
  await v.act("type", field, "Amina");
  await v.act("click", await find(v, "Name"), "");
  expect(posts).toEqual([]);
  await v.leave();
});

test("a new line typed into a field does not send the form", async () => {
  const v = await open("/post-form");
  await v.act("type", await find(v, "Name"), "Amina\n");
  expect(posts).toEqual([]);
  await v.leave();
});

test("an image button in a post form is held back", async () => {
  const v = await open("/image-form");
  const buy = (await v.look()).things.find((t) => t.kind.startsWith("image"));
  expect(buy).toBeDefined();
  expect(buy?.submits).toBe(true);
  await v.leave();
});

test("a form that sends a card number with get is held back", async () => {
  const v = await open("/get-form");
  expect((await find(v, "Pay now"))?.submits).toBe(true);
  await v.leave();
});

test("a button outside any form that posts is held back", async () => {
  const v = await open("/script-button");
  expect((await find(v, "Place order"))?.submits).toBe(true);
  await v.leave();
});

test("the live shop's Place order button is held back", async () => {
  const { serve } = await import("../fixtures/serve");
  const shopPort = port + 1;
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port},127.0.0.1:${shopPort}`;
  const shop = await serve(true, shopPort);
  const v = await Visitor.enter(
    browser,
    new URL(
      `http://127.0.0.1:${shopPort}/details?box=sindhri&name=A&address=B&phone=%2B923001234567`,
    ),
    laptop,
  );
  await v.open();
  const view = await v.look();
  shop.close();
  expect(view.things.find((t) => t.text === "Place order")?.submits).toBe(true);
  await v.leave();
});

test("script writes and native form sends are blocked even without a labelled button", async () => {
  const v = await open("/get-form");
  await v.page.evaluate(async () => {
    document.forms[0].submit();
    document.forms[0].requestSubmit();
    await fetch("/order", { method: "POST" }).catch(() => {});
  });
  await v.act("wait", undefined, "");
  expect(posts).toEqual([]);
  expect(gets).toEqual([]);
  await v.leave();
});

test("explicit permission allows sending", async () => {
  const v = await Visitor.enter(browser, new URL(base + "/post-form"), laptop, true);
  await v.open();
  await v.act("click", await find(v, "Place order"), "");
  expect(posts).toEqual(["/order"]);
  await v.leave();
});
