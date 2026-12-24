import { auth } from "@clerk/nextjs/server";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { PUT } from "@/app/api/settings/route";
import { closeAccount } from "@/lib/closed";
import { db, rows } from "@/lib/db";
import { preferences } from "@/lib/settings";

const owner = "user_Rune",
  other = "user_OtherRune";
const login = (userId: string | null) =>
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const put = (input: unknown) =>
  PUT(
    new Request("http://localhost/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );

async function clean() {
  for (const table of [
    "runs",
    "preferences",
    "closed_accounts",
    "deleted_visit_usage",
    "visit_limits",
    "release_checks",
  ])
    await db().query(`delete from ${table} where owner_id=any($1)`, [[owner, other]]);
}
beforeEach(async () => {
  login(owner);
  await clean();
});
afterAll(async () => {
  await clean();
  await db().end();
});

test("preferences validate partial updates, isolate owners and cap only when read", async () => {
  expect(await preferences(owner)).toEqual({ crowd: 5, shotDays: 14 });
  for (const input of [
    {},
    { owner, shotDays: 1 },
    { crowd: 1 },
    { crowd: "5" },
    { shotDays: 15 },
    { shotDays: 2 },
    null,
  ])
    expect((await put(input)).status).toBe(400);
  expect(await (await put({ crowd: 100, shotDays: 7 })).json()).toEqual({ crowd: 10, shotDays: 7 });
  await put({ shotDays: 1 });
  expect(await preferences(other)).toEqual({ crowd: 5, shotDays: 14 });
  await db().query(
    "insert into runs(owner_id,url,goal,crowd,status) select $1,'/','Find',5,'done' from generate_series(1,2)",
    [owner],
  );
  expect(await preferences(owner)).toEqual({ crowd: 100, shotDays: 1 });
  await closeAccount(owner);
  expect((await put({ crowd: 10 })).status).toBe(403);
  expect(await rows("select 1 from preferences where owner_id=$1", [owner])).toEqual([]);
});
