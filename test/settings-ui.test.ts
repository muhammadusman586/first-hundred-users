import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";

const app = process.env.UI_URL ?? "http://127.0.0.1:3053";
const shop = process.env.UI_SHOP ?? "http://127.0.0.1:3061";
const goal = "Order one box of mangoes to be delivered to your home.";
const up = await fetch(app)
  .then((r) => r.ok)
  .catch(() => false);
const ui = test.skipIf(!up || process.env.FHU_TEST_LOGIN !== "1");
const json = { "content-type": "application/json" };
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const save = (body: object) =>
  fetch(`${app}/api/settings`, { method: "PUT", headers: json, body: JSON.stringify(body) });

let browser: Browser;
let context: BrowserContext;
let page: Page;

beforeAll(async () => {
  if (!up) return;
  browser = await chromium.launch();
  const key = await fetch(`${app}/api/key`, {
    method: "PUT",
    headers: json,
    body: JSON.stringify({ key: "synthetic-browser-1234" }),
  });
  expect(key.status).toBe(200);
}, 60000);
beforeEach(async () => {
  if (!up) return;
  await save({ crowd: 5, shotDays: 14 });
  context = await browser.newContext();
  page = await context.newPage();
});
afterEach(() => context?.close());
afterAll(() => browser?.close());

async function start(crowd = 5) {
  const made = await fetch(`${app}/api/runs`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ url: shop, goal, crowd, maySubmit: true, allowed: true }),
  });
  expect(made.status, await made.clone().text()).toBe(201);
  return (await made.json()).id as string;
}
async function ended(id: string) {
  for (let i = 0; i < 90; i++) {
    const { run } = await (await fetch(`${app}/api/runs/${id}`)).json();
    if (["done", "stopped", "failed"].includes(run.status)) return run.status as string;
    await sleep(1000);
  }
  throw new Error("The visit did not end.");
}
async function stopped() {
  const id = await start();
  await fetch(`${app}/api/runs/${id}/stop`, { method: "POST" });
  await ended(id);
  return id;
}
const chosen = (name: string) => page.locator(`input[name=${name}]:checked`).inputValue();
const pick = (name: string, value: number) =>
  page.locator(`label:has(input[name=${name}][value="${value}"])`).click();
const refuse = (method: string, url: string) =>
  page.route(app + url, (route) =>
    route.request().method() === method
      ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
      : route.fallback(),
  );

ui("the usual crowd is saved and starts the next visit, but a draft wins", async () => {
  await page.goto(`${app}/app/settings`);
  await pick("crowd", 10);
  await page.getByText("New visits start with 10 visitors.").waitFor();
  await page.reload();
  expect(await chosen("crowd")).toBe("10");
  await page.goto(`${app}/app/new`);
  await page.getByRole("button", { name: "Send 10 visitors" }).waitFor();
  await page.getByRole("textbox", { name: "Website" }).fill("tea.example");
  await pick("crowd", 5);
  await page.reload();
  await page.getByRole("button", { name: "Send 5 visitors" }).waitFor();
  expect(await page.getByRole("textbox", { name: "Website" }).inputValue()).toBe("tea.example");
});

ui("a crowd that could not be saved goes back", async () => {
  await refuse("PUT", "/api/settings");
  await page.goto(`${app}/app/settings`);
  await pick("crowd", 10);
  await page.getByText("Could not save. Still 5 visitors.").waitFor();
  expect(await chosen("crowd")).toBe("5");
  await page.reload();
  expect(await chosen("crowd")).toBe("5");
});

ui("a shorter screenshot time asks first and goes back when it fails", async () => {
  await page.goto(`${app}/app/settings/your-data`);
  await pick("shots", 7);
  await page.getByRole("button", { name: "Keep 14 days" }).click();
  await expect.poll(() => chosen("shots")).toBe("14");
  await pick("shots", 7);
  await sleep(700);
  await page.getByRole("button", { name: /7 days$/ }).click();
  await page.getByText("Screenshots are kept for 7 days.").waitFor();
  await page.goto(`${app}/app/new`);
  await page.getByText("Screenshots are deleted 7 days after the visit ends.").waitFor();
  await page.goto(`${app}/app/settings/your-data`);
  expect(await chosen("shots")).toBe("7");
  await refuse("PUT", "/api/settings");
  await pick("shots", 1);
  await sleep(700);
  await page.getByRole("button", { name: /1 day$/ }).click();
  await page.getByText("Could not save. Still 7 days.").waitFor();
  expect(await chosen("shots")).toBe("7");
});

ui("a key check says what happened and keeps the key", async () => {
  await page.goto(`${app}/app/settings`);
  const answers: [number, string, string][] = [
    [400, "OpenAI rejected this key. Check the key or try another one.", "Rejected"],
    [429, "Wait a minute before checking your key again.", "Rejected"],
    [503, "Could not reach OpenAI. Try again later.", "Rejected"],
  ];
  for (const [status, error, chip] of answers) {
    await page.route(
      `${app}/api/key/check`,
      (route) => route.fulfill({ status, json: { error } }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Check key" }).click();
    await page.getByText(error).waitFor();
    expect(await page.getByText(chip, { exact: true }).count()).toBe(1);
    expect(await page.getByText("••••1234").count()).toBe(1);
  }
  await page.getByRole("button", { name: "Check key" }).click();
  await page.getByText("Accepted", { exact: true }).waitFor();
  expect(await page.getByText("Rejected", { exact: true }).count()).toBe(0);
  await page.getByRole("button", { name: "Check key" }).click();
  await page.getByText("Wait a minute before checking your key again.").waitFor();
  await page.getByText("Accepted", { exact: true }).waitFor();
});

ui("the theme on Settings and in the header always agree", async () => {
  await page.goto(`${app}/app/settings`);
  const header = page.getByRole("banner").getByRole("group", { name: "Theme" });
  for (const theme of ["Light", "System", "Dark"]) {
    await page
      .locator("label", { has: page.locator("input[name=theme]") })
      .getByText(theme)
      .click();
    expect(await header.getByRole("button", { pressed: true }).getAttribute("title")).toBe(theme);
  }
  for (const theme of ["Light", "System", "Dark"]) {
    await header.getByRole("button", { name: theme }).click();
    expect(await chosen("theme")).toBe(theme.toLowerCase());
  }
  const second = await context.newPage();
  await second.goto(`${app}/app/settings`);
  await second.getByRole("banner").getByRole("button", { name: "Light" }).click();
  await expect.poll(() => chosen("theme")).toBe("light");
  expect(await header.getByRole("button", { pressed: true }).getAttribute("title")).toBe("Light");
});

ui(
  "one notification for a visit across two tabs, and none when switched off",
  async () => {
    const told: string[] = [];
    await context.exposeFunction("toldTest", (title: string) => told.push(title));
    await context.addInitScript(() => {
      class Told {
        static permission = "granted";
        static requestPermission = async () => "granted";
        constructor(title: string) {
          (window as unknown as { toldTest: (title: string) => void }).toldTest(title);
        }
      }
      Object.defineProperty(window, "Notification", { value: Told });
    });
    await page.goto(`${app}/app/settings`);
    const toggle = page.getByRole("switch", { name: "Tell me when a visit finishes" });
    await toggle.click();
    await page.getByText("On in this browser.").waitFor();
    expect(told).toEqual(["Notifications are on"]);
    told.length = 0;
    const id = await start();
    const second = await context.newPage();
    await second.goto(`${app}/run/${id}`);
    const third = await context.newPage();
    await third.goto(`${app}/app/visits`);
    await ended(id);
    await expect.poll(() => told.length, { timeout: 20000 }).toBe(1);
    expect(told[0]).toBe(`Visit to ${new URL(shop).host} finished`);
    await sleep(3000);
    await third.reload();
    await second.goto(`${app}/app`);
    await sleep(3000);
    expect(told).toHaveLength(1);

    await toggle.click();
    await page.getByText("Off in this browser.").waitFor();
    const quiet = await start();
    await second.goto(`${app}/run/${quiet}`);
    await fetch(`${app}/api/runs/${quiet}/stop`, { method: "POST" });
    await ended(quiet);
    await sleep(3000);
    await toggle.click();
    await expect.poll(() => told.length).toBe(2);
    await sleep(2000);
    expect(told[1]).toBe("Notifications are on");
    expect(told).toHaveLength(2);
  },
  180000,
);

ui(
  "the download is the server's file and says screenshots are left out",
  async () => {
    await stopped();
    await page.goto(`${app}/app/settings/your-data`);
    await page.getByText("Screenshots are not included.").waitFor();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download everything" }).click(),
    ]);
    expect(file.suggestedFilename()).toBe("first-hundred-users.json");
    const chunks: Buffer[] = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
    const data = JSON.parse(Buffer.concat(chunks).toString());
    expect(data.visits.length).toBeGreaterThan(0);
    await refuse("GET", "/api/export");
    await page.getByRole("button", { name: "Download everything" }).click();
    await page.getByText("Could not prepare your file. Please try again.").waitFor();
  },
  120000,
);

ui(
  "deleting finished visits asks first, then shows the server's count everywhere",
  async () => {
    await stopped();
    await page.goto(`${app}/app/settings/your-data`);
    const button = page.getByRole("button", { name: "Delete finished visits" });
    const visits = page.getByRole("complementary").getByRole("link", { name: /^Visits/ });
    expect(await visits.innerText()).toMatch(/[1-9]/);
    await refuse("DELETE", "/api/runs/finished");
    await button.click();
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).innerText)).toBe(
      "Keep them",
    );
    await sleep(700);
    await page.getByRole("button", { name: "Delete for good" }).click();
    await page.getByText("Could not delete your visits. Please try again.").waitFor();
    await page.unroute(`${app}/api/runs/finished`);
    await button.click();
    await sleep(700);
    const [answer] = await Promise.all([
      page.waitForResponse(`${app}/api/runs/finished`),
      page.getByRole("button", { name: "Delete for good" }).click(),
    ]);
    const { deleted } = await answer.json();
    await page
      .getByText(`Deleted ${deleted} finished ${deleted === 1 ? "visit" : "visits"}.`)
      .waitFor();
    await page.getByText("You have no finished visits.").waitFor();
    await expect.poll(() => visits.innerText()).not.toMatch(/[1-9]/);
  },
  120000,
);
