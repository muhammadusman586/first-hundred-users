import { readFile } from "node:fs/promises";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";

const app = process.env.UI_URL ?? "http://127.0.0.1:3053";
const shop = process.env.UI_SHOP ?? "http://127.0.0.1:3061";
const goal = "Order one box of mangoes to be delivered to your home.";
let browser: Browser;
const up = await fetch(app)
  .then((r) => r.ok)
  .catch(() => false);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

beforeAll(async () => {
  browser = await chromium.launch();
  if (up && process.env.FHU_TEST_LOGIN === "1") {
    const response = await fetch(app + "/api/key", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: "synthetic-browser-1234" }),
    });
    expect(response.status).toBe(200);
  }
});
afterAll(async () => {
  await browser.close();
});

const make = async (width: number, height = 800) =>
  browser.newContext({
    viewport: { width, height },
    ...(width < 600 ? { hasTouch: true, isMobile: true } : {}),
  });

async function start(crowd = 5) {
  const response = await fetch(`${app}/api/runs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: shop, goal, crowd, maySubmit: true, allowed: true }),
  });
  return (await response.json()).id as string;
}

const state = async (id: string) => (await fetch(`${app}/api/runs/${id}`)).json();

async function finished(id: string, ms = 150000) {
  const end = Date.now() + ms;
  for (;;) {
    const snap = await state(id);
    if (["done", "stopped", "failed"].includes(snap.run.status)) return snap;
    if (Date.now() > end) throw new Error("did not finish");
    await sleep(1000);
  }
}

const overflow = (context: BrowserContext, url: string) =>
  context.newPage().then(async (page) => {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    await page.close();
    return wide;
  });

test.skipIf(!up || process.env.FHU_TEST_LOGIN !== "1")(
  "the first visit guide fits a phone and opens Settings and New visit from the keyboard",
  async () => {
    const context = await make(390);
    const page = await context.newPage();
    const guide = page.getByRole("region", { name: "Your first visit" });
    try {
      await fetch(app + "/api/key", { method: "DELETE" });
      await page.goto(app + "/app");
      await guide.waitFor();
      expect(await guide.getByRole("listitem").count()).toBe(3);
      for (const theme of ["Light", "Dark"]) {
        await page.getByRole("button", { name: theme, exact: true }).click();
        const skip = page.getByRole("link", { name: "Skip to content" });
        await skip.focus();
        expect((await skip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      }
      const link = guide.getByRole("link", { name: "Open Settings" });
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await link.press("Enter");
      await page.waitForURL(app + "/app/settings");
      const input = page.locator("input[type=password]");
      await input.fill("synthetic-browser-1234");
      await input.press("Enter");
      await page.getByText(/••••1234/).waitFor();
      await page.goto(app + "/app");
      await guide.getByRole("link", { name: "New visit" }).press("Enter");
      await page.waitForURL(app + "/app/new");
    } finally {
      await context.close();
    }
  },
);

test.skipIf(!up)(
  "the landing page, the start page and a visit page fit a small phone",
  async () => {
    const id = await start();
    const phone = await make(340, 700);
    expect(await overflow(phone, app)).toBeLessThanOrEqual(0);
    for (const path of ["app", "app/new", "app/visits", "app/problems", "app/visitors"])
      expect(await overflow(phone, `${app}/${path}`)).toBeLessThanOrEqual(0);
    expect(await overflow(phone, `${app}/run/${id}`)).toBeLessThanOrEqual(0);
    const page = await phone.newPage();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${app}/app/visits`);
    const card = page.locator(`main a[href="/run/${id}"]`);
    await card.waitFor();
    expect(await card.locator("time").isVisible()).toBe(true);
    expect(await card.locator("time").innerText()).toMatch(/\d+ \w+,? \d{2}:\d{2}/);
    expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "New visit" }).click();
    await page.waitForURL(`${app}/app/new`);
    expect(await page.locator("input[name=crowd]:checked").inputValue()).toBe("5");
    await page.getByText(/AI spending limit .*1\.00/).waitFor();
    await page
      .locator("label")
      .filter({ has: page.locator('input[name=crowd][value="10"]') })
      .click();
    await page.getByText(/AI spending limit .*1\.20/).waitFor();
    await phone.close();
    await fetch(`${app}/api/runs/${id}/stop`, { method: "POST" });
    await finished(id);
    await fetch(`${app}/api/runs/${id}`, { method: "DELETE" });
  },
  200000,
);

test.skipIf(!up)(
  "stopping immediately offers a prefilled restart without sending anyone",
  async () => {
    const id = await start();
    const response = await fetch(`${app}/api/runs/${id}/stop`, { method: "POST" });
    expect(response.ok).toBe(true);
    const context = await make(390);
    try {
      const page = await context.newPage();
      await page.goto(`${app}/run/${id}`);
      await page.getByRole("heading", { name: "Stopped before anyone got in" }).waitFor();
      expect(await page.getByText("Got there", { exact: true }).count()).toBe(0);
      await page.getByRole("link", { name: "Start again" }).press("Enter");
      await page.waitForURL(`${app}/app/new?restart=${id}`);
      expect(await page.locator("input[name=url]").inputValue()).toBe(new URL(shop).href);
      expect(await page.locator("textarea[name=goal]").inputValue()).toBe(goal);
      expect(await page.locator("input[name=allowed]").isChecked()).toBe(false);
    } finally {
      await context.close();
      await fetch(`${app}/api/runs/${id}`, { method: "DELETE" });
    }
  },
);

test.skipIf(!up)(
  "a visit survives a reload and can be deleted from a phone",
  async () => {
    const id = await start();
    const context = await make(390, 800);
    const page = await context.newPage();
    page.on("dialog", (d) => void d.accept());
    await page.goto(`${app}/run/${id}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await sleep(4000);
    await page.reload();
    await page.getByRole("button", { name: "Send everyone home" }).waitFor();
    await page.getByRole("button", { name: "Send everyone home" }).click();
    await page.getByRole("button", { name: "Delete" }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Delete" }).click();
    await sleep(700);
    await page.getByRole("button", { name: "Delete for good" }).click();
    await page.waitForURL(`${app}/app/visits`, { timeout: 15000 });
    expect((await fetch(`${app}/api/runs/${id}`)).status).toBe(404);
    await context.close();
  },
  200000,
);

const sendButton = (page: Page) => page.getByRole("button", { name: /^Send/ });
const asks: [string, string, RegExp][] = [
  ["http://localhost:3061", "Order one box of mangoes.", /can't reach that address/],
  ["ht!tp://x", "Order one box of mangoes.", /can't reach that address/],
  ["file:///etc/passwd", "Order one box of mangoes.", /not a website address/],
  ["http://169.254.169.254", "Order one box of mangoes.", /can't reach that address/],
  ["http://[::ffff:7f00:1]", "Order one box of mangoes.", /can't reach that address/],
  ["http://2130706433", "Order one box of mangoes.", /can't reach that address/],
];

for (const width of [1280, 390]) {
  test.skipIf(!up)(
    `the start form explains a bad address and starts nothing, at ${width}px`,
    async () => {
      const context = await make(width);
      const page = await context.newPage();
      const posts: number[] = [];
      page.on("response", (r) => {
        if (r.request().method() === "POST" && r.url().endsWith("/api/runs"))
          posts.push(r.status());
      });
      await page.goto(`${app}/app/new`);
      await page.waitForLoadState("networkidle");
      for (const [url, goal, message] of asks) {
        await page.fill("input[name=url]", url);
        await page.fill("textarea[name=goal]", goal);
        await page.check("input[name=allowed]", { force: true });
        await sendButton(page).click();
        await page.getByText(message).waitFor({ timeout: 10000 });
      }
      expect(posts.every((status) => status === 400)).toBe(true);
      expect(posts).toHaveLength(asks.length);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      await context.close();
    },
    120000,
  );
}

test.skipIf(!up)(
  "the start form cannot be sent without permission or with a short goal",
  async () => {
    const context = await make(390);
    const page = await context.newPage();
    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/runs")) posts.push(r.url());
    });
    await page.goto(`${app}/app/new`);
    await page.waitForLoadState("networkidle");
    await page.fill("input[name=url]", "example.com");
    await page.fill("textarea[name=goal]", "Order one box of mangoes.");
    await sendButton(page).click();
    await page.fill("textarea[name=goal]", "x");
    await page.check("input[name=allowed]", { force: true });
    await sendButton(page).click();
    await sleep(800);
    expect(posts).toEqual([]);
    await context.close();
  },
);

test.skipIf(!up)("the start form can be used with the keyboard alone", async () => {
  const context = await make(1280);
  const page = await context.newPage();
  await page.goto(`${app}/app/new`);
  await page.waitForLoadState("networkidle");
  const seen: string[] = [];
  await page.focus("input[name=url]");
  for (let i = 0; i < 12; i++) {
    seen.push(
      await page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        return `${e.tagName}:${(e as HTMLInputElement).name || e.textContent?.trim().slice(0, 12)}`;
      }),
    );
    await page.keyboard.press("Tab");
  }
  expect(seen).toContain("TEXTAREA:goal");
  expect(seen).toContain("INPUT:crowd");
  expect(seen).toContain("INPUT:allowed");
  expect(seen.some((s) => s.startsWith("BUTTON:Send"))).toBe(true);
  const outline = await page.evaluate(() => {
    const e = document.querySelector("input[name=url]") as HTMLElement;
    e.focus();
    const c = getComputedStyle(e);
    return c.outlineStyle !== "none" || c.boxShadow !== "none";
  });
  expect(outline).toBe(true);
  await context.close();
});

test.skipIf(!up)(
  "a visit that was sent home does not claim that nothing got in the way",
  async () => {
    const id = await start();
    const context = await make(1280);
    const page = await context.newPage();
    await page.goto(`${app}/run/${id}`);
    await page.getByRole("button", { name: "Send everyone home" }).click();
    await page.getByRole("button", { name: "Delete" }).waitFor({ timeout: 30000 });
    expect(await page.getByText("Nothing got in their way").count()).toBe(0);
    await context.close();
    await fetch(`${app}/api/runs/${id}`, { method: "DELETE" });
  },
  200000,
);

test.skipIf(!up)(
  "a replay opens at the step it was linked to, on a phone",
  async () => {
    const id = await start();
    const snap = await finished(id);
    const seat = snap.seats.find((s: { steps: number }) => s.steps > 1);
    const context = await make(390, 800);
    const page = await context.newPage();
    await page.goto(`${app}/run/${id}/visitor/${seat.id}?step=2`);
    expect(await page.getByRole("button", { name: /^2\b/ }).getAttribute("aria-current")).toBe(
      "step",
    );
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide).toBeLessThanOrEqual(0);
    const bad = await page.goto(`${app}/run/${id}/visitor/${seat.id}?step=999`);
    expect(bad?.status()).toBe(200);
    await page.goto(`${app}/run/${id}/visitor/${seat.id}?step=abc`);
    expect(await page.getByRole("button", { name: /^1\b/ }).getAttribute("aria-current")).toBe(
      "step",
    );
    await context.close();
    await fetch(`${app}/api/runs/${id}`, { method: "DELETE" });
  },
  200000,
);

async function saveAndRemoveCheck(page: Page) {
  await page.getByRole("button", { name: "Save as release check" }).press("Enter");
  await page.getByRole("link", { name: "Saved in release checks" }).click();
  const panel = page.getByRole("region", { name: "Release checks" });
  await panel.getByText("Add a box and open the basket.").waitFor();
  const run = panel.getByRole("button", { name: "Run again" });
  expect((await run.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.route(
    "**/again?source=check",
    (r) => r.fulfill({ status: 429, json: { error: "Only one visit at a time." } }),
    { times: 1 },
  );
  await run.press("Enter");
  await panel.getByText("Only one visit at a time.").waitFor();
  await page.route(
    "**/again?source=check",
    (r) =>
      r.fulfill({
        status: 428,
        json: {
          proof: {
            origin: shop,
            record: null,
            code: "test",
            file: shop + "/.well-known/first-hundred-users.txt",
          },
        },
      }),
    { times: 1 },
  );
  await run.press("Enter");
  await panel.getByRole("button", { name: "Check website" }).waitFor();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const remove = panel.getByRole("button", { name: "Remove", exact: true });
  await remove.press("Enter");
  await panel.getByRole("button", { name: "Cancel" }).press("Escape");
  await page.waitForFunction(() => document.activeElement?.textContent === "Remove");
  await remove.press("Enter");
  const confirm = panel.getByRole("button", { name: "Remove check" });
  await confirm.waitFor();
  await sleep(700);
  await confirm.press("Enter");
  await panel.getByText(/Save a finished visit/).waitFor();
  expect(await panel.evaluate((element) => document.activeElement === element)).toBe(true);
}

async function reviewProblem(page: Page, id: string) {
  const choices = page.getByRole("group", { name: "Your review" });
  const confirm = choices.getByRole("button", { name: "Confirmed", exact: true });
  const cannot = choices.getByRole("button", { name: "Couldn't reproduce" });
  const mark = async (name: string) => {
    const response = page.waitForResponse((r) => r.url().endsWith("/review"));
    await choices.getByRole("button", { name, exact: true }).press("Enter");
    expect((await response).status()).toBe(204);
    await page
      .locator('[aria-label="Your review"] [aria-disabled=true]')
      .first()
      .waitFor({ state: "detached" });
  };
  await choices.waitFor();
  const boxes = await choices.getByRole("button").evaluateAll((items) =>
    items.map((item) => {
      const { top, width, height } = item.getBoundingClientRect();
      return [top, width, height];
    }),
  );
  expect(boxes).toHaveLength(3);
  for (const [top, width, height] of boxes) {
    expect(top).toBe(boxes[0][0]);
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  await mark("Confirmed");
  await page.reload();
  await confirm.waitFor();
  expect(await confirm.getAttribute("aria-pressed")).toBe("true");
  await page.route("**/review", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await cannot.press("Enter");
  await page.getByText(/Couldn’t save your review/).waitFor();
  expect(await confirm.getAttribute("aria-pressed")).toBe("true");
  await mark("Confirmed");
  expect(await confirm.getAttribute("aria-pressed")).toBe("false");
  await mark("Couldn't reproduce");
  expect(await cannot.getAttribute("aria-pressed")).toBe("true");
  await mark("Dismissed");
  await page.getByText("All reported problems have been dismissed.").waitFor();
  expect(await page.getByText("Copy as bug report").count()).toBe(0);
  await page.locator("#dismissed > summary:focus").waitFor();
  expect(await page.locator("#dismissed").getAttribute("open")).toBeNull();
  expect(
    await page
      .locator("dt")
      .filter({ hasText: /^Problems$/ })
      .locator("xpath=..")
      .locator("dd span")
      .first()
      .textContent(),
  ).toBe("0");
  await page.goto(app + "/app/problems");
  await page.getByText("All reported problems have been dismissed.").first().waitFor();
  await page.getByText("Dismissed (1)").press("Enter");
  await page.getByRole("link", { name: /Add is out of keyboard reach/ }).click();
  const restore = page.getByRole("button", { name: /Restore Add/ });
  await restore.waitFor();
  const response = page.waitForResponse((r) => r.url().endsWith("/review"));
  await restore.press("Enter");
  expect((await response).status()).toBe(204);
  await page.locator("#problems button[aria-expanded]:focus").waitFor();
  await page.goto(app + "/run/" + id + "?issue=1");
  await confirm.waitFor();
  expect(await confirm.getAttribute("aria-pressed")).toBe("false");
  await mark("Confirmed");
}

test.skipIf(!up)(
  "copy a snag and retry the affected visitor with a mouse",
  async () => {
    const context = await make(375);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: app });
    const page = await context.newPage();
    const response = await fetch(app + "/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: shop + "/boxes",
        goal: "Add a box and open the basket.",
        crowd: 5,
        maySubmit: false,
        allowed: true,
      }),
    });
    const { id } = await response.json();
    let next: string | undefined;
    try {
      const initial = await finished(id);
      expect(initial.issues[0]?.title).toBe("Add is out of keyboard reach");
      await page.goto(`${app}/run/${id}/compare`);
      await page.getByRole("heading", { name: "No earlier visit to compare with" }).waitFor();
      const crumb = page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByText("Compare", { exact: true });
      expect(await crumb.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.getByRole("link", { name: "Open visit" }).press("Enter");
      await page.waitForURL(`${app}/run/${id}#visit-again`);
      await page.getByRole("button", { name: "Visit again" }).waitFor();
      await saveAndRemoveCheck(page);
      await page.goto(`${app}/run/${id}?issue=1`);
      await reviewProblem(page, id);
      await page.getByRole("button", { name: "Copy as bug report" }).click();
      await page.getByText("Report copied").waitFor();
      const report = await page.evaluate(() => navigator.clipboard.readText());
      expect(report).toContain("Confirmed by a person");
      expect(report).toContain("keyboard only");
      expect(report).toContain("Use a native button for Add.");
      expect(report).toContain(`/run/${id}/visitor/${initial.seats[3].id}?step=1`);
      await page.getByText(/AI spending limit .*1\.00/).waitFor();
      const start = page.waitForResponse((r) => r.url().endsWith("/retry"));
      await page.getByRole("button", { name: "Retry with a mouse" }).click();
      next = (await (await start).json()).id;
      expect(next).toBeTruthy();
      const result = await finished(next!);
      expect(result.run).toMatchObject({
        goal: initial.run.goal,
        may_submit: false,
        url: initial.run.url,
        budget: 1,
        crowd: 1,
      });
      expect(result.seats[0].persona).toEqual({ ...initial.seats[3].persona, hands: "mouse" });
      expect(result.seats[0]).toMatchObject({ status: "reached", goal_outcome: "completed" });
      expect(result.pair.original.status).toBe("left");
      expect(result.pair.evidence.target).toBe("Add");
      await page.getByText(/first recorded difference was at step 1/).waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    } finally {
      await context.close();
      for (const run of [next, id])
        if (run) await fetch(`${app}/api/runs/${run}`, { method: "DELETE" });
    }
  },
  200000,
);

test.skipIf(!up || process.env.FHU_TEST_LOGIN !== "1")(
  "Settings preserves a draft, hides the key and stops active visits on removal",
  async () => {
    const context = await make(390);
    const page = await context.newPage();
    const dummy = "synthetic-browser-5678";
    try {
      await page.goto(app + "/app/new");
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("dialog").getByRole("link", { name: "Settings" }).click();
      await page.getByText(/••••1234/).waitFor();
      for (const name of ["Light", "Dark", "System"]) {
        const theme = page.getByRole("button", { name, exact: true });
        const box = await theme.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
        expect(box?.width).toBeGreaterThanOrEqual(44);
        await theme.press("Enter");
        expect(await theme.getAttribute("aria-pressed")).toBe("true");
      }
      await page.getByRole("button", { name: "Replace" }).click();
      const input = page.locator("input[type=password]");
      expect(await input.getAttribute("autocomplete")).toBe("off");
      expect(await input.getAttribute("type")).toBe("password");
      await input.fill(dummy);
      await input.press("Enter");
      await page.getByText(/••••5678/).waitFor();
      for (const theme of ["Light", "Dark"]) {
        await page.getByRole("button", { name: theme, exact: true }).click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      }
      expect(await (await fetch(app + "/app/settings")).text()).not.toContain(dummy);
      const id = await start();
      await page.getByRole("button", { name: "Remove", exact: true }).click();
      await page.getByText(/stops all your visits/).waitFor();
      await page.getByRole("button", { name: "Remove key" }).click();
      await input.waitFor();
      const snap = await finished(id);
      expect(snap.run.status).toBe("stopped");
      expect(snap.run.problem).toContain("removed");
      expect(JSON.stringify(snap)).not.toContain(dummy);
      await fetch(app + "/api/runs/" + id, { method: "DELETE" });
      await page.goto(app + "/app/new");
      await page.fill("input[name=url]", shop);
      await page.fill("textarea[name=goal]", goal);
      await page.getByRole("button", { name: "Open Settings" }).click();
      await input.fill("synthetic-browser-1234");
      await page.getByRole("button", { name: "Save key" }).click();
      await page.waitForURL(app + "/app/new?resume=1");
      await page.getByRole("button", { name: "Send 5 visitors" }).waitFor();
      expect(await page.locator("input[name=url]").inputValue()).toBe(shop);
      expect(await page.locator("textarea[name=goal]").inputValue()).toBe(goal);
    } finally {
      await context.close();
    }
  },
  120000,
);

for (const theme of ["Light", "Dark"]) {
  test.skipIf(!up)(
    `Settings and Back keep a phone draft in one tab in ${theme} mode`,
    async () => {
      const context = await make(390);
      const page = await context.newPage();
      try {
        await page.goto(app + "/app/new");
        await page.getByRole("button", { name: theme, exact: true }).click();
        await page.fill("input[name=url]", shop);
        await page.fill("textarea[name=goal]", goal);
        await page.locator('label:has(input[value="10"])').click();
        await page.check("input[name=maySubmit]");
        await page.check("input[name=allowed]");
        await page.getByRole("button", { name: "Open menu" }).click();
        await page.getByRole("dialog").getByRole("link", { name: "Settings" }).click();
        await page.waitForURL(app + "/app/settings");
        await page.goBack();
        await page.waitForURL(app + "/app/new");
        expect(await page.locator("input[name=url]").inputValue()).toBe(shop);
        expect(await page.locator("textarea[name=goal]").inputValue()).toBe(goal);
        expect(await page.locator("input[name=crowd]:checked").inputValue()).toBe("10");
        expect(await page.locator("input[name=maySubmit]").isChecked()).toBe(true);
        expect(await page.locator("input[name=allowed]").isChecked()).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
        const other = await context.newPage();
        await other.goto(app + "/app/new");
        expect(await other.locator("input[name=url]").inputValue()).toBe("");
        await page.reload();
        expect(await page.locator("textarea[name=goal]").inputValue()).toBe(goal);
        await sendButton(page).click();
        await page.waitForURL(app + "/run/*");
        const id = page.url().split("/").pop();
        await fetch(app + "/api/runs/" + id + "/stop", { method: "POST" });
        await fetch(app + "/api/runs/" + id, { method: "DELETE" });
        await page.goto(app + "/app/new");
        expect(await page.locator("input[name=url]").inputValue()).toBe("");
      } finally {
        await context.close();
      }
    },
    60000,
  );
}

test.skipIf(!up || process.env.FHU_TEST_LOGIN !== "1")(
  "a lower spending limit persists on a phone",
  async () => {
    const context = await make(390);
    try {
      const page = await context.newPage();
      await page.goto(app + "/app/settings/usage");
      await page.waitForLoadState("networkidle");
      const amount = page.getByLabel("24-hour spending limit (USD)");
      const previous = await amount.inputValue();
      await amount.fill("2.50");
      await page.getByRole("button", { name: "Save limit" }).click();
      await page.getByText("Saved a $2.50 limit for new visits.").waitFor();
      await page.reload();
      expect(Number(await amount.inputValue())).toBe(2.5);
      await page.waitForLoadState("networkidle");
      await amount.fill(previous);
      await page.getByRole("button", { name: "Save limit" }).click();
      await page.getByText(/Saved a \$/).waitFor();
    } finally {
      await context.close();
    }
  },
);

for (const width of [390, 1280]) {
  test.skipIf(!up || process.env.FHU_TEST_LOGIN !== "1")(
    `website verification keeps every visit field and works from the keyboard at ${width}px`,
    async () => {
      const context = await make(width);
      try {
        await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: app });
        const page = await context.newPage();
        const origin = "https://shop.example:8443";
        const proof = {
          origin,
          code: "fhu=" + "x".repeat(43),
          file: origin + "/.well-known/first-hundred-users.txt",
          record: "_fhu.shop.example",
        };
        const missing = "We haven’t found the proof file yet.";
        const destination = origin + "/basket";
        await page.route("**/api/runs", (route) => {
          const address = route.request().postDataJSON().url;
          if (address === "http://shop.example")
            return route.fulfill({
              status: 400,
              json: {
                error: "This address sends visitors to " + origin + ". Use that address instead.",
                redirectUrl: destination,
              },
            });
          const ip = "https://93.184.216.34";
          const challenge =
            address === ip
              ? { ...proof, origin: ip, file: proof.file.replace(origin, ip), record: null }
              : proof;
          return route.fulfill({ status: 428, json: { proof: challenge, error: missing } });
        });
        let checks = 0;
        await page.route("**/api/site-proof", (route) =>
          ++checks === 1
            ? route.fulfill({ status: 428, json: { error: missing, proof } })
            : route.fulfill({ json: { verified: true } }),
        );
        if (width === 390) await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(app + "/app/new");
        await page.fill("input[name=url]", "http://shop.example");
        await page.fill("textarea[name=goal]", goal);
        await page.locator('label:has(input[value="10"])').click();
        await page.check("input[name=maySubmit]");
        await page.check("input[name=allowed]");
        await sendButton(page).click();
        const check = page.getByRole("button", { name: "Check website" });
        const swap = page.getByRole("button", { name: "Use this address" });
        await swap.waitFor();
        expect(await check.count()).toBe(0);
        await swap.press("Enter");
        expect(await page.inputValue("input[name=url]")).toBe(destination);
        await page.reload();
        await page.locator("input[name=url]").waitFor();
        expect(await page.inputValue("input[name=url]")).toBe(destination);
        await sendButton(page).click();
        await check.waitFor();
        const title = page.getByRole("heading", { name: "Show that shop.example:8443 is yours" });
        await title.waitFor();
        expect(await page.getByText(missing).count()).toBe(0);
        await page.waitForFunction(() => document.activeElement?.tagName === "H3");
        if (width === 390) {
          const y = (await title.boundingBox())!.y;
          expect(y).toBeGreaterThanOrEqual(57);
          expect(y).toBeLessThan(110);
        }
        const download = page.waitForEvent("download");
        await page.getByRole("link", { name: "Download file" }).press("Enter");
        const file = await download;
        expect(file.suggestedFilename()).toBe("first-hundred-users.txt");
        expect(await readFile(await file.path(), "utf8")).toBe(proof.code);
        for (const theme of ["Light", "Dark"]) {
          await page.getByRole("button", { name: theme, exact: true }).click();
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
          expect((await check.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        }
        for (const [label, value] of [
          ["value", proof.code],
          ["name", proof.record],
          ["type", "TXT"],
          ["file address", proof.file],
        ]) {
          const copy = page.getByRole("button", { name: "Copy " + label });
          expect((await copy.boundingBox())?.height).toBeGreaterThanOrEqual(44);
          await copy.press("Enter");
          await copy.locator("xpath=../..").getByText("Copied", { exact: true }).waitFor();
          expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
        }
        await check.press("Enter");
        await page.getByText(missing).waitFor();
        await check.press("Enter");
        await page.getByText("Verified. Select Send to start the visit.").waitFor();
        await sendButton(page).click();
        await check.waitFor();
        expect(await page.inputValue("input[name=url]")).toBe(origin + "/basket");
        expect(await page.inputValue("textarea[name=goal]")).toBe(goal);
        expect(await page.inputValue("input[name=crowd]:checked")).toBe("10");
        expect(await page.isChecked("input[name=maySubmit]")).toBe(true);
        expect(await page.isChecked("input[name=allowed]")).toBe(true);
        await page.fill("input[name=url]", shop);
        await check.waitFor({ state: "detached" });
        await page.fill("input[name=url]", "https://93.184.216.34");
        await sendButton(page).click();
        await page.getByRole("heading", { name: "Show that 93.184.216.34 is yours" }).waitFor();
        expect(await page.getByText("Add a DNS record").count()).toBe(0);
        expect(await page.getByRole("link", { name: "Download file" }).count()).toBe(1);
      } finally {
        await context.close();
      }
    },
  );
}
