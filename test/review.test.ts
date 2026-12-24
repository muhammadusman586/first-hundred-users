import { auth } from "@clerk/nextjs/server";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { PUT } from "@/app/api/runs/[id]/review/route";
import { GET } from "@/app/api/runs/[id]/report/route";
import { db } from "@/lib/db";
import { problems, trips } from "@/lib/overview";
import { pastRuns, snapshot } from "@/lib/views";
import { startRun, repeatRun } from "@/lib/runs";
import { comparison } from "@/lib/compare";

const owner = "user_review";
const signIn = (userId: string) =>
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
let id: string, visit: string, issues: string[];
const context = (run = id) => ({ params: Promise.resolve({ id: run }) });
const update = (issue: string, review: unknown, run = id, origin = "http://localhost") =>
  PUT(
    new Request("http://localhost/api/runs/" + run + "/review", {
      method: "PUT",
      headers: { origin },
      body: JSON.stringify({ issue, review, owner_id: owner }),
    }),
    context(run),
  );
const report = () =>
  GET(
    new Request(
      "http://localhost/api/runs/" + id + "/report?issue=" + issues[0] + "&visit=" + visit,
    ),
    context(),
  );

async function seed(run: string) {
  const seat = (await snapshot(owner, run))!.seats[0].id;
  await db().query("update runs set status = 'done' where id = $1", [run]);
  await db().query(
    "insert into steps(visit_id,n,page,title,thought,patience,action,snag,snag_kind) values ($1,1,'/','Cart','Stuck',3,'click','Hidden checkout','blocked')",
    [seat],
  );
  const rows = await db().query(
    `insert into issues(run_id,rank,title,why,fix,page,evidence,visitors,stopped)
    select $1,n,'Problem ' || n,'Hidden','Show it','/',$2,7-n,7-n from generate_series(1,6) n returning id, rank`,
    [run, JSON.stringify([{ visit: seat, n: 1 }])],
  );
  return {
    visit: seat,
    issues: rows.rows.sort((a, b) => a.rank - b.rank).map((row) => row.id as string),
  };
}

const clear = () => db().query("delete from runs where owner_id = $1", [owner]);
beforeEach(async () => {
  signIn(owner);
  await clear();
  id = (
    await startRun(owner, {
      url: "https://review.example/",
      goal: "Order fruit",
      crowd: 10,
      maySubmit: false,
    })
  ).id;
  ({ visit, issues } = await seed(id));
});
afterAll(async () => {
  await clear();
  await db().end();
});

test("only the owner can review an issue on its own run and origin", async () => {
  signIn("user_other");
  const foreign = await update(issues[0], "confirmed");
  expect(foreign.status).toBe(404);
  expect(await foreign.text()).toBe(await (await update(crypto.randomUUID(), "confirmed")).text());
  signIn(owner);
  expect((await update(issues[0], "confirmed", crypto.randomUUID())).status).toBe(404);
  expect((await update(issues[0], "dismissed", id, "https://elsewhere.example")).status).toBe(403);
  expect((await update(issues[0], "maybe")).status).toBe(400);
  expect((await snapshot(owner, id))!.issues[0].review).toBeNull();
});

test("mark priority keeps severity order, and dismissals leave every total and top problem", async () => {
  for (const [i, mark] of [
    "unreproduced",
    "dismissed",
    null,
    "confirmed",
    "confirmed",
    null,
  ].entries())
    expect((await update(issues[i], mark)).status).toBe(204);
  const all = await trips(owner);
  expect(all[0]).toMatchObject({ issues: 5, dismissed: 1, top: "Problem 4" });
  expect((await pastRuns(owner))[0]).toMatchObject({ issues: 5, top: "Problem 4" });
  expect((await problems(owner, all)).map((p) => p.rank)).toEqual([4, 5, 3, 6, 1]);
  expect((await problems(owner, all, true)).map((p) => p.rank)).toEqual([2]);
  expect((await snapshot(owner, id))!.issues.map((i) => i.rank)).toEqual([4, 5, 3, 6, 1, 2]);
  for (const issue of issues) await update(issue, "dismissed");
  const empty = await trips(owner);
  expect(empty[0]).toMatchObject({ issues: 0, dismissed: 6, top: null });
  expect((await pastRuns(owner))[0]).toMatchObject({ issues: 0, top: null });
  expect(await problems(owner, empty)).toEqual([]);
  expect(await problems(owner, empty, true)).toHaveLength(6);
});

test("report wording follows the review, dismissed reports are unavailable and undo clears the time", async () => {
  for (const [mark, text] of [
    ["confirmed", "Confirmed by a person"],
    ["unreproduced", "A person couldn't reproduce this"],
    ["dismissed", null],
  ]) {
    await update(issues[0], mark);
    const saved = (await snapshot(owner, id))!.issues.find((i) => i.id === issues[0])!;
    expect(saved.reviewed_at).toBeTruthy();
    const response = await report();
    if (text) expect(await response.text()).toContain(text);
    else expect(response.status).toBe(404);
    expect((await update(issues[0], null)).status).toBe(204);
    expect((await snapshot(owner, id))!.issues[0]).toMatchObject({
      review: null,
      reviewed_at: null,
    });
    expect(await (await report()).text()).toContain("Not reviewed by a person yet");
  }
});

test("earlier marks stay on the original evidence, dismissed issues leave comparison counts", async () => {
  await update(issues[0], "confirmed");
  await update(issues[1], "dismissed");
  const next = await repeatRun(owner, id);
  await seed(next.id);
  const result = (await comparison(owner, next.id))!;
  expect(result.after.issues.every((i) => i.review === null)).toBe(true);
  const changes = Object.values(result.groups).flat();
  expect(changes.find((item) => item.before?.id === issues[0])?.before?.review).toBe("confirmed");
  expect(changes.some((item) => item.before?.id === issues[1])).toBe(false);
});
