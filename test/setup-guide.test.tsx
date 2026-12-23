import { auth } from "@clerk/nextjs/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import Overview from "@/app/app/page";
import { db } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { seedKey } from "./key-fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const owner = "user_setup";
const other = "user_setup_other";
const visit = { url: "https://example.org/", goal: "Find shipping", crowd: 5, maySubmit: false };

async function dashboard(site?: string) {
  vi.mocked(auth).mockResolvedValue({ userId: owner } as Awaited<ReturnType<typeof auth>>);
  return renderToStaticMarkup(await Overview({ searchParams: Promise.resolve({ site }) }));
}

afterEach(async () => {
  await db().query("delete from runs where owner_id in ($1, $2)", [owner, other]);
  await db().query("delete from api_keys where owner_id in ($1, $2)", [owner, other]);
});

test("setup only counts the current account's key and visitor activity", async () => {
  await seedKey(other);
  const foreign = await startRun(other, visit);
  await db().query("update runs set status = 'done' where id = $1", [foreign.id]);
  const empty = await dashboard();
  expect(empty).toContain('href="/app/settings"');
  expect(empty).not.toContain("Complete.");
  expect(empty).not.toContain(foreign.id);
  await seedKey(owner);
  const keyed = await dashboard();
  expect(keyed.match(/Complete\./g)).toHaveLength(1);
  expect(keyed).toContain('href="/app/new"');
  const run = await startRun(owner, visit);
  const watching = await dashboard();
  expect(watching.match(/Complete\./g)).toHaveLength(2);
  expect(watching).toContain("Watch live");
  expect(watching).toContain(`href="/run/${run.id}"`);
  expect(await dashboard("missing.example")).not.toContain("Your first visit");
  await db().query("update visits set last_page = '/' where run_id = $1 and seat = 1", [run.id]);
  expect(await dashboard()).toContain("Watch live");
  await db().query("update runs set status = 'reading' where id = $1", [run.id]);
  expect(await dashboard()).toContain("Watch live");
  await db().query("update runs set status = 'done' where id = $1", [run.id]);
  expect(await dashboard()).not.toContain("Your first visit");
});

test("a stopped first run with no pages offers another visit and a finished run hides setup", async () => {
  await seedKey(owner);
  const run = await startRun(owner, visit);
  await db().query("update runs set status = 'stopped' where id = $1", [run.id]);
  const stopped = await dashboard();
  expect(stopped).toContain('href="/app/new"');
  expect(stopped).not.toContain("Watch live");
  await db().query("update runs set status = 'done' where id = $1", [run.id]);
  expect(await dashboard()).not.toContain("Your first visit");
});
