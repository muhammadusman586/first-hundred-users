import { firefox, webkit, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";

const app = process.env.UI_URL ?? "http://127.0.0.1:3053";
const up = await fetch(app)
  .then((r) => r.ok)
  .catch(() => false);
const login = up && process.env.FHU_TEST_LOGIN === "1";
const engines = up
  ? (
      await Promise.all([
        ["firefox", firefox],
        ["webkit", webkit],
      ] as const).then((list) =>
        Promise.all(
          list.map(
            async ([name, type]) =>
              [
                name,
                await type.launch().catch(() => {
                  console.warn(`${name} is not installed: run "npx playwright install ${name}"`);
                  return null;
                }),
              ] as const,
          ),
        ),
      )
    ).filter((entry): entry is readonly ["firefox" | "webkit", Browser] => entry[1] !== null)
  : [];
const widths = [1280, 390];
const themes = ["dark", "light"] as const;

beforeAll(async () => {
  if (!login) return;
  const response = await fetch(app + "/api/key", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: "synthetic-browser-1234" }),
  });
  expect(response.status).toBe(200);
});

afterAll(async () => {
  await Promise.all(engines.map(([, browser]) => browser.close()));
});

const open = (browser: Browser, name: string, width: number, theme: string) =>
  browser
    .newContext({
      viewport: { width, height: 800 },
      ...(width < 600 ? { hasTouch: true, ...(name === "webkit" ? { isMobile: true } : {}) } : {}),
    })
    .then(async (context) => {
      await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
      return context;
    });

const tab = (name: string) =>
  name === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const ring = (page: Page) =>
  page.evaluate(() => {
    const style = getComputedStyle(document.activeElement!);
    return (
      (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) ||
      style.boxShadow !== "none"
    );
  });

for (const [name, browser] of engines)
  for (const width of widths)
    for (const theme of themes) {
      test(`${name} at ${width}px in ${theme} shows the landing page without sideways scrolling and starts keyboard use on the skip link`, async () => {
        const context = await open(browser, name, width, theme);
        try {
          const page = await context.newPage();
          await page.goto(app);
          await page.waitForLoadState("networkidle");
          expect(await overflow(page)).toBeLessThanOrEqual(0);
          expect(await page.locator("h1").count()).toBe(1);
          expect(
            await page.evaluate(() => document.documentElement.classList.contains("dark")),
          ).toBe(theme === "dark");
          await page.keyboard.press(tab(name));
          expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(
            "Skip to content",
          );
          expect(await ring(page)).toBe(true);
        } finally {
          await context.close();
        }
      }, 60000);

      test.skipIf(!login)(
        `${name} at ${width}px in ${theme} fits every dashboard page and fills New visit from the keyboard`,
        async () => {
          const context = await open(browser, name, width, theme);
          try {
            const page = await context.newPage();
            for (const path of [
              "app",
              "app/new",
              "app/visits",
              "app/problems",
              "app/visitors",
              "app/settings",
            ]) {
              await page.goto(`${app}/${path}`);
              await page.waitForLoadState("networkidle");
              expect(await overflow(page), path).toBeLessThanOrEqual(0);
              expect(await page.getByRole("heading", { level: 1 }).count(), path).toBeGreaterThan(
                0,
              );
            }
            await page.goto(`${app}/app/new`);
            await page.locator("input[name=url]").fill("http://127.0.0.1:3061");
            await page.locator("textarea[name=goal]").fill("Order one box of mangoes.");
            const allowed = page.locator("input[name=allowed]");
            await allowed.focus();
            await page.keyboard.press("Space");
            expect(await allowed.isChecked()).toBe(true);
            expect(await ring(page)).toBe(true);
            await page.keyboard.press(tab(name));
            expect(await page.evaluate(() => document.activeElement?.textContent)).toMatch(
              /Send \d+ visitors/,
            );
            expect(await ring(page)).toBe(true);
          } finally {
            await context.close();
          }
        },
        120000,
      );
    }

if (engines.length === 0)
  test.skip("Firefox and WebKit checks need the app running with FHU_TEST_LOGIN=1 and both browsers installed", () => {});
