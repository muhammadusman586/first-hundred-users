import type { Browser } from "playwright";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { serve } from "../fixtures/serve";
import { launch, Visitor } from "@/lib/browser";
import { makeCrowd } from "@/lib/personas";

let browser: Browser, shop: Server, secret: Server, trap: Server;
let touched = 0;
const port = Number(process.env.TEST_PORT ?? 3091);
const shopUrl = `http://127.0.0.1:${port}`,
  secretHost = `127.0.0.1:${port + 1}`,
  trapUrl = `http://127.0.0.1:${port + 2}`;
const [laptop, phone, weak, keyboard] = makeCrowd(4);
const enter = async (who = laptop, url = `${shopUrl}/`) => {
  const v = await Visitor.enter(browser, new URL(url), who, true);
  await v.open();
  return v;
};

beforeAll(async () => {
  process.env.PRACTICE_HOSTS = `127.0.0.1:${port},127.0.0.1:${port + 2}`;
  browser = await launch();
  shop = await serve(true, port);
  secret = createServer((_, res) => {
    touched++;
    res.end("secret");
  }).listen(port + 1, "127.0.0.1");
  trap = createServer((req, res) => {
    if (req.url === "/jump")
      return void res.writeHead(302, { location: `http://${secretHost}/jumped` }).end();
    res.setHeader("content-type", "text/html");
    res.end(
      `<title>Trap</title><img src="http://${secretHost}/a.png"><img src="/jump"><a href="/jump">Jump</a><iframe src="http://localhost:${port + 1}/"></iframe><script>fetch("http://${secretHost}/x",{mode:"no-cors"}).catch(()=>{});new WebSocket("ws://${secretHost}/")</script><a href="http://${secretHost}/">Go</a><form><input type="email"><button>Send</button></form><form role="search"><input><button>Search</button></form>`,
    );
  }).listen(port + 2, "127.0.0.1");
});
afterAll(async () => {
  await browser.close();
  [shop, secret, trap].forEach((s) => s.close());
});

test("a keyboard visitor cannot use a control made only for the mouse", async () => {
  const v = await enter(keyboard, `${shopUrl}/boxes`);
  const { things } = await v.look();
  expect(things.filter((t) => t.text === "Add").map((t) => t.reach)).toEqual([false, false]);
  expect(things.find((t) => t.text === "Delivery areas")?.reach).toBe(true);
  await v.leave();
});

test("on a phone, what is under the cookie notice is not offered", async () => {
  const v = await enter(phone, `${shopUrl}/details?box=sindhri`);
  const before = await v.look();
  expect(before.things.some((t) => t.text === "Continue")).toBe(false);
  await v.act(
    "click",
    before.things.find((t) => t.text === "x"),
    "",
  );
  expect((await v.look()).things.some((t) => t.text === "Continue")).toBe(true);
  await v.leave();
});

test("weak eyes get a softer picture", async () => {
  const v = await enter(weak);
  const view = await v.look();
  expect(view.image.equals(view.raw)).toBe(false);
  await v.leave();
});

test("typing and pressing work, and a dead button changes nothing at first", async () => {
  const v = await enter(laptop, `${shopUrl}/details?box=sindhri`);
  for (const [label, text] of [
    ["Full name", "Amina Khan"],
    ["Address", "12 Canal Road"],
    ["Phone", "+92 300 1234567"],
  ])
    await v.act(
      "type",
      (await v.look()).things.find((t) => t.text === label),
      text,
    );
  await v.act(
    "click",
    (await v.look()).things.find((t) => t.text === "Continue"),
    "",
  );
  const ready = await v.look();
  expect(ready.title).toContain("Check your order");
  await v.act(
    "click",
    ready.things.find((t) => t.text === "Place order"),
    "",
  );
  expect((await v.look()).title).toContain("Check your order");
  await v.leave();
});

test("a site cannot use a visitor to reach private machines", async () => {
  const v = await enter(laptop, `${trapUrl}/`);
  const view = await v.look();
  expect(view.things.find((t) => t.text === "Send")?.submits).toBe(true);
  expect(view.things.find((t) => t.text === "Search")?.submits).toBe(false);
  await v.act(
    "click",
    view.things.find((t) => t.text === "Go"),
    "",
  );
  expect((await v.look()).title).toBe("Trap");
  await v.act(
    "click",
    (await v.look()).things.find((t) => t.text === "Jump"),
    "",
  );
  await v.look();
  expect(touched).toBe(0);
  await v.leave();
});
