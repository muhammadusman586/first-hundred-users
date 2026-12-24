import { chromium, firefox, webkit, type Browser, type Locator, type Page } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";
import { clearStill, holdWorker, releaseWorker, seedStill } from "./still-run";

const app = process.env.UI_URL ?? "http://127.0.0.1:3053";
const shop = process.env.UI_SHOP ?? "http://127.0.0.1:3061";
const goal = "Order one box of mangoes to be delivered to your home.";
const up = await fetch(app)
  .then((r) => r.ok)
  .catch(() => false);
const login = up && process.env.FHU_TEST_LOGIN === "1";
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const types = { chromium, firefox, webkit };
const names = Object.keys(types) as (keyof typeof types)[];
const browsers = new Map<string, Browser>();
const still = { five: "", crowd: "" };
const ids: string[] = [];
let later = "";

type Reach = {
  name: string;
  height: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  own: boolean;
};

if (up)
  for (const name of names)
    await types[name]
      .launch()
      .then((browser) => browsers.set(name, browser))
      .catch(() => console.warn(`${name} is not installed: run "npx playwright install ${name}"`));

const json = { "content-type": "application/json" };

async function finished(id: string, ms = 150000) {
  const end = Date.now() + ms;
  for (;;) {
    const snap = await (await fetch(`${app}/api/runs/${id}`)).json();
    if (["done", "stopped", "failed"].includes(snap.run.status)) return snap;
    if (Date.now() > end) throw new Error("did not finish");
    await sleep(1000);
  }
}

const phone = async (browser: Browser) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await context.addInitScript(() => localStorage.setItem("theme", "dark"));
  return context;
};

const settled = async (page: Page, id: string, seats: number) => {
  await page.goto(`${app}/run/${id}`);
  const avatars = page.locator("[data-seat] a");
  await expect.poll(() => avatars.count(), { timeout: 20000 }).toBe(seats);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState === "finished" || a.effect?.getComputedTiming().iterations === Infinity,
      ),
  );
  return avatars;
};

const reach = (target: Locator): Promise<Reach> =>
  target.evaluate(async (el): Promise<Reach> => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    const end = performance.now() + 3000;
    let before = "";
    let same = 0;
    while (same < 3 && performance.now() < end) {
      await frame();
      const rect = el.getBoundingClientRect();
      const now = [rect.left, rect.top, rect.width, rect.height, scrollY].join();
      same = rect.width * rect.height > 0 && now === before ? same + 1 : 0;
      before = now;
    }
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const owns = (py: number) => {
      const hit = document.elementFromPoint(x, py);
      return !!hit && el.contains(hit);
    };
    let top = y;
    while (top > y - 80 && owns(top - 0.5)) top -= 0.5;
    let bottom = y;
    while (bottom < y + 80 && owns(bottom + 0.5)) bottom += 0.5;
    return {
      name: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40),
      height: bottom - top,
      top: top + scrollY,
      bottom: bottom + scrollY,
      left: box.left,
      right: box.right,
      own: owns(y),
    };
  });

const reaches = async (page: Page, target: Locator) => {
  const count = await target.count();
  const out: Reach[] = [];
  for (let i = 0; i < count; i++) out.push(await reach(target.nth(i)));
  return out;
};

const edges = async (page: Page, buttons: Locator) => {
  const count = await buttons.count();
  for (let i = 0; i < count; i++)
    for (const side of ["top", "bottom"] as const) {
      const neighbour = buttons.nth((i + 1) % count);
      await neighbour.tap();
      await expect.poll(() => neighbour.getAttribute("aria-pressed")).toBe("true");
      expect(await buttons.nth(i).getAttribute("aria-pressed"), `tab ${i + 1} before`).toBe(
        "false",
      );
      const at = await buttons.nth(i).evaluate(async (el) => {
        el.scrollIntoView({ block: "center", behavior: "instant" });
        let before = "";
        let same = 0;
        while (same < 3) {
          await new Promise((done) => requestAnimationFrame(done));
          const rect = el.getBoundingClientRect();
          const now = [rect.left, rect.top, rect.width, rect.height].join();
          same = now === before ? same + 1 : 0;
          before = now;
        }
        const rect = el.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom };
      });
      expect(
        at.bottom - at.top,
        `tab ${i + 1} is ${at.bottom - at.top} px tall`,
      ).toBeGreaterThanOrEqual(44);
      await page.touchscreen.tap(at.x, side === "top" ? at.top + 3 : at.bottom - 3);
      await expect
        .poll(() => buttons.nth(i).getAttribute("aria-pressed"), {
          message: `${side} edge of tab ${i + 1}`,
        })
        .toBe("true");
    }
};

const judge = (found: Reach[], least = 1) => {
  expect(found.length).toBeGreaterThanOrEqual(least);
  for (const r of found) {
    expect(r.own, `${r.name} is covered by something else`).toBe(true);
    expect(r.height, `${r.name} is ${r.height} px tall`).toBeGreaterThanOrEqual(43);
  }
  for (const a of found)
    for (const b of found)
      if (a !== b && a.left < b.right && b.left < a.right)
        expect(a.bottom <= b.top || b.bottom <= a.top, `${a.name} and ${b.name} overlap`).toBe(
          true,
        );
};

beforeAll(async () => {
  if (!login) return;
  const key = await fetch(app + "/api/key", {
    method: "PUT",
    headers: json,
    body: JSON.stringify({ key: "synthetic-browser-1234" }),
  });
  expect(key.status).toBe(200);
  const first = await fetch(`${app}/api/runs`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ url: shop, goal, crowd: 5, maySubmit: true, allowed: true }),
  });
  expect(first.status).toBe(201);
  const { id } = await first.json();
  ids.push(id);
  expect((await finished(id)).run.status).toBe("done");
  const again = await fetch(`${app}/api/runs/${id}/again`, { method: "POST" });
  expect(again.status).toBe(201);
  later = (await again.json()).id;
  ids.push(later);
  await finished(later);
  await holdWorker();
  still.five = await seedStill(5);
  still.crowd = await seedStill(25);
}, 400000);

afterAll(async () => {
  if (login) {
    await clearStill([still.five, still.crowd].filter(Boolean));
    await releaseWorker();
  }
  for (const id of ids) await fetch(`${app}/api/runs/${id}`, { method: "DELETE" }).catch(() => {});
  await Promise.all([...browsers.values()].map((browser) => browser.close()));
});

for (const name of names) {
  const check = (label: string, body: (page: Page) => Promise<void>) =>
    test.skipIf(!login)(
      `${name}: ${label}`,
      async () => {
        const browser = browsers.get(name);
        if (!browser) return;
        const context = await phone(browser);
        try {
          await body(await context.newPage());
        } finally {
          await context.close();
        }
      },
      60000,
    );

  check("the live visitor links of five visitors are tall enough to tap", async (page) => {
    const found = await reaches(page, await settled(page, still.five, 5));
    judge(found, 5);
  });

  check("25 visitors wrap onto rows that stay apart and keep their own taps", async (page) => {
    const avatars = await settled(page, still.crowd, 25);
    const found = await reaches(page, avatars);
    judge(found, 25);
    const pitch = await page.locator("ol > li > ul").evaluateAll((lists) =>
      lists.map((list) => {
        const tops = [
          ...new Set([...list.querySelectorAll("a")].map((a) => a.getBoundingClientRect().top)),
        ].sort((x, y) => x - y);
        return tops.slice(1).map((top, i) => top - tops[i]);
      }),
    );
    const gaps = pitch.flat();
    expect(gaps.length).toBeGreaterThan(0);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(44);
  });

  check(
    "the visitor filter tabs and Show all pages are tall enough on a still page",
    async (page) => {
      await settled(page, still.crowd, 25);
      const tabs = page.getByRole("group", { name: "Show" }).getByRole("button");
      expect(await tabs.count()).toBe(4);
      await edges(page, tabs);
      const more = page.getByRole("button", { name: /^Show all \d+ pages$/ });
      judge(await reaches(page, more), 1);
      await tabs.nth(2).tap();
      expect(await tabs.nth(2).getAttribute("aria-pressed")).toBe("true");
      await more.tap();
      await page.getByRole("button", { name: "Show fewer" }).waitFor();
    },
  );

  check("the cards of visitors are tall enough on a still page", async (page) => {
    await settled(page, still.crowd, 25);
    const cards = page.locator('li > a[href*="/visitor/"]:has(span.truncate)');
    judge(await reaches(page, cards), 25);
  });

  check("the overview stat links open from anywhere on the card", async (page) => {
    await page.goto(`${app}/app`);
    const links = page.locator("h2 > a");
    judge(await reaches(page, links), 4);
  });

  check("the breadcrumb and the website link on a finished visit are tall enough", async (page) => {
    await page.goto(`${app}/run/${later}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    const crumb = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link");
    const host = page.locator('a[target="_blank"]').first();
    judge([...(await reaches(page, crumb)), ...(await reaches(page, host))], 2);
    const widths = await page
      .locator(".stagger > *")
      .evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().width * 10) / 10),
      );
    const wide = widths.filter((w) => w > 350);
    expect(wide.length).toBeGreaterThan(1);
    expect(new Set(wide).size).toBe(1);
  });

  check("the website link on a replay and the step slider are tall enough", async (page) => {
    const snap = await (await fetch(`${app}/api/runs/${later}`)).json();
    const seat = snap.seats.find((s: { steps: number }) => s.steps > 1) ?? snap.seats[0];
    await page.goto(`${app}/run/${later}/visitor/${seat.id}?step=2`);
    await page.getByRole("button", { name: /^2\b/ }).waitFor();
    const found = [
      ...(await reaches(page, page.locator("a:has(.lucide-arrow-left)").first())),
      ...(await reaches(page, page.getByRole("slider", { name: "Step" }))),
    ];
    judge(found, 2);
    const steps = await reaches(page, page.locator("ol button"));
    judge(steps, 2);
  });

  check("the compare links are tall enough", async (page) => {
    await page.goto(`${app}/run/${later}/compare`);
    await page.getByText("Visit comparison").waitFor();
    const crumb = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link");
    const scores = page
      .locator("a:has(.lucide-arrow-up-right)")
      .filter({ hasText: /^(Earlier|Repeat) visit/ });
    judge([...(await reaches(page, crumb)), ...(await reaches(page, scores))], 3);
  });

  check("the visitor count options and the permission rows are tall enough", async (page) => {
    await page.goto(`${app}/app/new`);
    await page.locator("input[type=radio]").first().waitFor({ state: "attached" });
    const options = page.locator("label:has(input[type=radio])");
    judge(await reaches(page, options), 5);
    const sizes = options.filter({ hasText: /^\d+$/ });
    expect(await sizes.count()).toBe(5);
    for (const box of await sizes.evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect().height),
    ))
      expect(box).toBeGreaterThanOrEqual(44);
    const rows = await reaches(page, page.locator("label:has(input[type=checkbox])"));
    for (const row of rows) expect(row.height).toBeGreaterThanOrEqual(43);
    const box = await page.locator("input[type=checkbox]").last().boundingBox();
    expect(box?.width).toBe(20);
    await page
      .locator("input[type=checkbox]")
      .last()
      .evaluate((el) => ((el as HTMLInputElement).checked = false));
    const row = page.locator("label:has(input[type=checkbox])").last();
    const at = await row.boundingBox();
    await page.touchscreen.tap(at!.x + at!.width - 4, at!.y + at!.height - 4);
    expect(await page.locator("input[type=checkbox]").last().isChecked()).toBe(true);
  });

  for (const path of [
    "/app/settings",
    "/app/settings/usage",
    "/app/settings/your-data",
    "/app/account",
  ])
    check(`everything to tap on ${path} is tall enough`, async (page) => {
      await page.goto(`${app}${path}`, { waitUntil: "networkidle" });
      const targets = page
        .locator("a:visible, button:visible, label:has(input:not([type=hidden])):visible")
        .filter({ hasNotText: "Skip to content" });
      judge(await reaches(page, targets), 1);
    });

  test.skipIf(!login)(
    `${name}: a mouse on a wide screen gets no larger tap areas`,
    async () => {
      const browser = browsers.get(name);
      if (!browser) return;
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        const page = await context.newPage();
        await page.goto(`${app}/run/${later}`);
        const crumb = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link");
        expect(await crumb.evaluate((el) => getComputedStyle(el).position)).toBe("static");
        const host = page.locator('a[target="_blank"]').first();
        expect(await host.evaluate((el) => getComputedStyle(el, "::after").content)).toBe("none");
        expect(await host.evaluate((el) => getComputedStyle(el).position)).toBe("static");
        const [found] = await reaches(page, host);
        expect(found.height).toBeLessThan(40);
      } finally {
        await context.close();
      }
    },
    60000,
  );
}
