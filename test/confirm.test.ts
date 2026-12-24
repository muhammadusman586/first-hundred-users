import { chromium, firefox, webkit, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";

const app = process.env.UI_URL ?? "http://127.0.0.1:3053";
const shop = process.env.UI_SHOP ?? "http://127.0.0.1:3061";
const goal = "Order one box of mangoes to be delivered to your home.";
const up = await fetch(app)
  .then((r) => r.ok)
  .catch(() => false);
const login = up && process.env.FHU_TEST_LOGIN === "1";
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const types = { chromium, firefox, webkit };
const names = ["chromium", "firefox", "webkit"] as const;
const browsers = new Map<string, Browser>();
if (login)
  for (const name of names) {
    const browser = await types[name].launch().catch(() => null);
    if (browser) browsers.set(name, browser);
    else console.warn(`${name} is not installed: run "npx playwright install ${name}"`);
  }

const focused = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText.trim());

let visit = "";

beforeAll(async () => {
  if (!login) return;
  const response = await fetch(app + "/api/key", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: "synthetic-browser-1234" }),
  });
  expect(response.status).toBe(200);
  visit = await stoppedVisit();
}, 120000);
afterAll(async () => {
  if (visit) await fetch(`${app}/api/runs/${visit}`, { method: "DELETE" });
  await Promise.all([...browsers.values()].map((browser) => browser.close()));
});

async function stoppedVisit() {
  const made = await fetch(`${app}/api/runs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: shop, goal, crowd: 5, maySubmit: true, allowed: true }),
  });
  const { id } = await made.json();
  await fetch(`${app}/api/runs/${id}/stop`, { method: "POST" });
  for (let i = 0; i < 60; i++) {
    const { run } = await (await fetch(`${app}/api/runs/${id}`)).json();
    if (["done", "stopped", "failed"].includes(run.status)) return id as string;
    await sleep(1000);
  }
  throw new Error("did not stop");
}

const exists = async (id: string) => (await fetch(`${app}/api/runs/${id}`)).status === 200;

async function onVisit(name: string, check: (page: Page) => Promise<void>) {
  const context = await browsers.get(name)!.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    await page.goto(`${app}/run/${visit}`);
    await page.getByRole("button", { name: "Delete", exact: true }).waitFor();
    await check(page);
  } finally {
    await context.close();
  }
}

async function onSettings(name: string, check: (page: Page) => Promise<void>) {
  await fetch(app + "/api/key", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: "synthetic-browser-1234" }),
  });
  const context = await browsers.get(name)!.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    await page.goto(`${app}/app/settings`);
    await page.getByRole("button", { name: "Remove", exact: true }).waitFor();
    await check(page);
  } finally {
    await context.close();
  }
}

for (const name of names) {
  const it = test.skipIf(!browsers.has(name));

  it(`${name}: Delete moves focus to Keep it, and Escape or Keep it puts focus back on Delete`, async () => {
    await onVisit(name, async (page) => {
      const del = page.getByRole("button", { name: "Delete", exact: true });
      const keep = page.getByRole("button", { name: "Keep it" });
      await del.focus();
      await page.keyboard.press("Enter");
      await keep.waitFor();
      expect(await focused(page)).toBe("Keep it");
      await page.keyboard.press("Escape");
      await del.waitFor();
      expect(await page.getByRole("button", { name: "Delete for good" }).count()).toBe(0);
      expect(await focused(page)).toBe("Delete");
      await del.click();
      await keep.click();
      await del.waitFor();
      expect(await focused(page)).toBe("Delete");
    });
  }, 120000);

  it(`${name}: pressing Enter twice on Delete keeps the visit`, async () => {
    await onVisit(name, async (page) => {
      await page.getByRole("button", { name: "Delete", exact: true }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await sleep(1500);
      expect(await exists(visit)).toBe(true);
    });
  }, 120000);

  it(`${name}: double clicking Delete keeps the visit`, async () => {
    await onVisit(name, async (page) => {
      const del = page.getByRole("button", { name: "Delete", exact: true });
      await del.dblclick();
      await sleep(1500);
      expect(await exists(visit)).toBe(true);
    });
  }, 120000);

  it(`${name}: Remove moves focus to Cancel, and Escape or Cancel puts focus back on the button that was used`, async () => {
    await onSettings(name, async (page) => {
      const remove = page.getByRole("button", { name: "Remove", exact: true });
      const replace = page.getByRole("button", { name: "Replace", exact: true });
      const cancel = page.getByRole("button", { name: "Cancel" });
      await remove.focus();
      await page.keyboard.press("Enter");
      await cancel.waitFor();
      expect(await focused(page)).toBe("Cancel");
      await page.keyboard.press("Enter");
      await remove.waitFor();
      expect(await focused(page)).toBe("Remove");
      await remove.click();
      await cancel.waitFor();
      await page.keyboard.press("Escape");
      await remove.waitFor();
      expect(await focused(page)).toBe("Remove");
      await replace.click();
      await page.locator("input[type=password]").waitFor();
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("INPUT");
      await page.keyboard.press("Escape");
      await replace.waitFor();
      expect(await focused(page)).toBe("Replace");
    });
  }, 120000);
}
