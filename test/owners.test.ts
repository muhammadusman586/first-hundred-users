import { seedKey } from "./key-fixture";
import { isValidElement } from "react";
import { auth } from "@clerk/nextjs/server";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import Overview from "@/app/app/page";
import NewVisit from "@/app/app/new/page";
import Problems from "@/app/app/problems/page";
import Visitors from "@/app/app/visitors/page";
import Visits from "@/app/app/visits/page";
import Result from "@/app/run/[id]/page";
import Compare from "@/app/run/[id]/compare/page";
import Replay from "@/app/run/[id]/visitor/[visit]/page";
import VisitLayout from "@/app/run/[id]/layout";
import { POST as create } from "@/app/api/runs/route";
import { GET, DELETE } from "@/app/api/runs/[id]/route";
import { GET as live } from "@/app/api/runs/[id]/live/route";
import { GET as report } from "@/app/api/runs/[id]/report/route";
import { GET as shot } from "@/app/api/shots/[visit]/[n]/route";
import { POST as stop } from "@/app/api/runs/[id]/stop/route";
import { POST as retry } from "@/app/api/runs/[id]/retry/route";
import { POST as again } from "@/app/api/runs/[id]/again/route";
import { db } from "@/lib/db";
import { getRun, startRun, repeatRun } from "@/lib/runs";
import { trips, problems } from "@/lib/overview";
import { pastRuns, replay, snapshot } from "@/lib/views";
import { dropShots, saveShot } from "@/lib/shots";
import { claim } from "@/worker/crowd";

const users = ["user_Alpha", "user_Beta"];
const asUser = (userId: string) =>
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const context = (id: string, visit: string) => ({
  params: Promise.resolve({ id, visit, n: "1" }),
  searchParams: Promise.resolve({}),
  children: null,
});
const data = { goal: "Order fruit", crowd: 5, maySubmit: false };
async function seed(owner: string) {
  const { id } = await startRun(owner, {
    ...data,
    url: "https://" + owner.slice(5).toLowerCase() + ".example/",
  });
  await db().query("update runs set status='done' where id=$1", [id]);
  await db().query("update visits set status='left',ending='Stuck' where run_id=$1", [id]);
  const visit = (await snapshot(owner, id))!.seats[3].id;
  await db().query(
    "insert into steps (visit_id,n,page,title,thought,patience,action) values ($1,1,'/','Test','Stuck',3,'click')",
    [visit],
  );
  const issue = (
    await db().query(
      "insert into issues (run_id,rank,title,why,fix,page,evidence,visitors,stopped) values ($1,1,$2,'Hidden','Show it','/',$3,1,1) returning id",
      [id, owner, JSON.stringify([{ visit, n: 1 }])],
    )
  ).rows[0].id as string;
  await saveShot(id, visit, 1, Buffer.from(owner));
  const next = await repeatRun(owner, id);
  await db().query("update runs set status='done' where id=$1", [next.id]);
  return { owner, id, visit, issue, next: next.id };
}
type Fixture = Awaited<ReturnType<typeof seed>>;
let a: Fixture, b: Fixture;
beforeAll(async () => {
  await db().query("delete from runs");
  await Promise.all(users.map(seedKey));
  [a, b] = await Promise.all(users.map(seed));
});
afterAll(async () => {
  await Promise.all([a, b].filter(Boolean).map((f) => dropShots(f.id)));
  await db().query("delete from runs");
  await db().end();
});

for (const page of [Overview, Visits, Problems, Visitors]) {
  test(page.name + " lists only the current person's sites", async () => {
    for (const [self, other] of [
      [a, b],
      [b, a],
    ]) {
      asUser(self.owner);
      const result = JSON.stringify(
        await page({ searchParams: Promise.resolve({}) }),
        (_, value) => (isValidElement(value) ? value.props : value),
      );
      expect(result).toContain(self.owner.slice(5).toLowerCase() + ".example");
      expect(result).not.toContain(other.owner.slice(5).toLowerCase() + ".example");
      expect(result).not.toContain(other.id);
    }
  });
}

test("the new visit form and submission use the signed-in account", async () => {
  vi.stubEnv("PRACTICE_HOSTS", "127.0.0.1:4712");
  for (const owner of users) {
    asUser(owner);
    expect(await NewVisit({ searchParams: Promise.resolve({}) })).toBeTruthy();
    const response = await create(
      new Request("http://localhost/api/runs", {
        method: "POST",
        body: JSON.stringify({
          ...data,
          allowed: true,
          url: "http://127.0.0.1:4712/",
          owner_id: "user_Intruder",
        }),
      }),
    );
    expect(response.status).toBe(201);
    const { id } = await response.json();
    expect(await getRun(owner, id)).toBeTruthy();
    expect(await getRun("user_Intruder", id)).toBeUndefined();
    await db().query("delete from runs where id=$1", [id]);
  }
  vi.unstubAllEnvs();
});

test("only the owner can restore a website and goal from a visit", async () => {
  asUser(a.owner);
  const restart = (id: string) => NewVisit({ searchParams: Promise.resolve({ restart: id }) });
  const page = await restart(a.id);
  const run = await getRun(a.owner, a.id);
  expect(page.props.children[1].props).toMatchObject({ url: run.url, goal: run.goal });
  for (const id of [b.id, crypto.randomUUID(), "invalid"]) {
    await expect(restart(id)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  }
});

for (const page of [Result, Replay, Compare, VisitLayout]) {
  test(page.name + " hides another person's run like a missing run", async () => {
    for (const [self, other] of [
      [a, b],
      [b, a],
    ]) {
      asUser(self.owner);
      await expect(
        page(context(page === Compare ? self.next : self.id, self.visit)),
      ).resolves.toBeDefined();
      for (const id of [page === Compare ? other.next : other.id, crypto.randomUUID()]) {
        await expect(page(context(id, other.visit))).rejects.toMatchObject({
          digest: "NEXT_HTTP_ERROR_FALLBACK;404",
        });
      }
    }
  });
}

for (const [name, handler] of Object.entries({
  GET,
  DELETE,
  live,
  shot,
  report,
  stop,
  retry,
  again,
})) {
  test(name + " returns identical 404 responses for missing and foreign records", async () => {
    for (const [self, other] of [
      [a, b],
      [b, a],
    ]) {
      asUser(self.owner);
      const call = async (id: string, visit: string) => {
        const request = new Request(
          "http://localhost/api/runs/" + id + "?issue=" + other.issue + "&visit=" + visit,
          {
            method: ["stop", "retry", "again"].includes(name)
              ? "POST"
              : handler === DELETE
                ? "DELETE"
                : "GET",
            body:
              handler === retry
                ? JSON.stringify({ issue: other.issue, visit, change: "hands" })
                : undefined,
          },
        );
        const response = await handler(request, context(id, visit));
        expect(response.status).toBe(404);
        return response.text();
      };
      expect(await call(other.id, other.visit)).toEqual(
        await call(crypto.randomUUID(), crypto.randomUUID()),
      );
      expect(await getRun(other.owner, other.id)).toBeTruthy();
    }
  });
}

test("screenshots, reports, results and live updates remain available to each owner", async () => {
  for (const f of [a, b]) {
    asUser(f.owner);
    const ctx = context(f.id, f.visit);
    const req = new Request("http://localhost/?visit=" + f.visit + "&issue=" + f.issue);
    expect(await (await shot(req, ctx)).text()).toBe(f.owner);
    expect((await report(req, ctx)).status).toBe(200);
    expect((await GET(req, ctx)).status).toBe(200);
    const stream = await live(req, ctx);
    expect(stream.status).toBe(200);
    await stream.body!.cancel();
  }
});

test("a valid run cannot be combined with another person's visit or issue", async () => {
  expect(await replay(a.owner, a.id, b.visit)).toBeUndefined();
  expect(await repeatRun(a.owner, b.id)).toBeUndefined();
  expect(await problems(a.owner, await trips(b.owner))).toEqual([]);
  expect((await pastRuns(a.owner)).map((r) => r.id)).not.toContain(b.id);
  asUser(a.owner);
  await expect(Replay(context(a.id, b.visit))).rejects.toMatchObject({
    digest: "NEXT_HTTP_ERROR_FALLBACK;404",
  });
});

test("unassigned runs stay out of the dashboard, results and worker queue", async () => {
  const { id } = await startRun(a.owner, { ...data, url: "https://hidden.example" });
  await db().query("update runs set owner_id=null where id=$1", [id]);
  for (const owner of users) {
    expect(await snapshot(owner, id)).toBeUndefined();
    expect((await trips(owner)).map((r) => r.id)).not.toContain(id);
  }
  expect(await claim()).toBeUndefined();
});
