import { auth } from "@clerk/nextjs/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import NewVisit from "@/app/app/new/page";
import General from "@/app/app/settings/page";
import UsagePage from "@/app/app/settings/usage/page";
import DataPage from "@/app/app/settings/your-data/page";
import { Screen } from "@/components/Screen";
import { UsageView, type Usage } from "@/components/settings/UsageView";
import { db } from "@/lib/db";
import { firstCrowdNote } from "@/lib/policy";
import { startRun } from "@/lib/runs";
import { updatePreferences } from "@/lib/settings";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: vi.fn(),
}));

const owner = "user_SettingsPages";
const none = { searchParams: Promise.resolve({}) };
const goal = { searchParams: Promise.resolve({ url: "tea.example", goal: "Buy tea" }) };
const html = async (page: Promise<React.ReactNode>) => renderToStaticMarkup(await page);
const picked = (page: string, name: string) =>
  page
    .match(new RegExp(`<input[^>]*name="${name}"[^>]*>`, "g"))
    ?.find((input) => input.includes("checked"))
    ?.match(/value="(\d+)"/)?.[1];

async function clear() {
  for (const table of ["runs", "deleted_visit_usage", "preferences"])
    await db().query(`delete from ${table} where owner_id=$1`, [owner]);
}
async function past(status: string, cost = 0) {
  const { id } = await startRun(owner, {
    url: "https://tea.example/",
    goal: "Buy tea",
    crowd: 5,
    maySubmit: false,
  });
  await db().query("update runs set status=$2,cost=$3,finished_at=now() where id=$1", [
    id,
    status,
    cost,
  ]);
}

beforeEach(async () => {
  vi.mocked(auth).mockResolvedValue({ userId: owner } as Awaited<ReturnType<typeof auth>>);
  await clear();
});
afterEach(clear);
afterAll(() => db().end());

test("New visit starts with the usual crowd and names the saved screenshot days", async () => {
  await updatePreferences(owner, { crowd: 10, shotDays: 1 });
  const page = await html(NewVisit(goal));
  expect(picked(page, "crowd")).toBe("10");
  expect(page).toContain("Screenshots are deleted 1 day after the visit ends.");
});

test("a new account cannot pick or start with a crowd above its limit", async () => {
  await updatePreferences(owner, { crowd: 50 });
  expect(picked(await html(NewVisit(goal)), "crowd")).toBe("10");
  const settings = await html(General(none));
  expect(picked(settings, "crowd")).toBe("10");
  expect(settings).toContain(firstCrowdNote);
  for (const size of [25, 50, 100])
    expect(settings).toMatch(
      new RegExp(`<input[^>]*disabled=""[^>]*name="crowd"[^>]*value="${size}"`),
    );
  await past("done");
  await past("done");
  expect(picked(await html(General(none)), "crowd")).toBe("50");
});

test("usage and saved visits come from the account", async () => {
  await past("done", 0.5);
  await past("stopped", 0.25);
  const usage = await html(UsagePage());
  expect(usage).toContain("8 left");
  expect(usage).toContain("$0.75");
  const data = await html(DataPage());
  expect(data).toContain("You have 2 finished visits.");
  expect(data).toContain("Screenshots are not included.");
  await clear();
  expect(await html(DataPage())).toContain("You have no finished visits.");
});

test("the usage line explains what limits the next visit", () => {
  const usage: Usage = {
    starts: 0,
    startLimit: 10,
    spent: 0,
    held: 0,
    spendingLimit: 15,
    month: { visits: 0, visitors: 0, cost: 0 },
  };
  const say = (change: Partial<Usage>) =>
    renderToStaticMarkup(<UsageView usage={{ ...usage, ...change }} />);
  expect(say({})).toContain("No visits in the last 24 hours.");
  expect(say({ spendingLimit: 0 })).toContain("Your $0 spending limit pauses new visits.");
  expect(say({ starts: 1, held: 1.2 })).toContain("$1.20 is held for your visit in progress.");
  expect(say({ starts: 10 })).toContain("All 10 places are used.");
  expect(say({ spendingLimit: 0.5 })).toContain("Raise your limit below.");
  expect(say({ starts: 3, spent: 14.5, nextBudgetAt: "2026-12-24T10:00:00Z" })).toContain(
    "The smallest visit needs $1.00. More frees up",
  );
  expect(renderToStaticMarkup(<UsageView usage={null} />)).toContain("Could not load your usage.");
});

test("a deleted screenshot names the days that applied to it", () => {
  const screen = (after?: number | null) =>
    renderToStaticMarkup(
      <Screen visit="v" n={1} device="laptop" page="/" alt="" gone after={after} />,
    );
  expect(screen(1)).toContain("Screenshot deleted after 1 day.");
  expect(screen(7)).toContain("Screenshot deleted after 7 days.");
  expect(screen(null)).toContain("Screenshot deleted after 14 days.");
});
