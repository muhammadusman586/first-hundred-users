import { afterAll, beforeEach, expect, test } from "vitest";
import { db } from "@/lib/db";
import { startRun } from "@/lib/runs";
import { claim, type Job } from "@/worker/crowd";

const [ann, ben, cat, dan] = ["user_TurnA", "user_TurnB", "user_TurnC", "user_TurnD"];
const send = (owner: string, crowd: number) =>
  startRun(owner, { url: "https://example.com/", goal: "Look around", crowd, maySubmit: false });
const leave = (job: Job) =>
  db().query("update visits set status = 'left', lease_until = null where id = $1", [job.id]);

async function enter(count: number) {
  const jobs: Job[] = [];
  for (let i = 0; i < count; i++) jobs.push((await claim())!);
  return jobs;
}
const owners = (jobs: Job[]) => jobs.map((job) => job.run.owner_id);

beforeEach(async () => {
  await db().query("delete from runs");
});
afterAll(async () => {
  await db().query("delete from runs");
  await db().end();
});

test("someone who starts after a crowd of 100 gets the next free place", async () => {
  await send(ann, 100);
  const inside = await enter(3);
  expect(owners(inside)).toEqual([ann, ann, ann]);
  await send(ben, 5);
  await leave(inside[0]);
  expect(owners(await enter(1))).toEqual([ben]);
  await leave(inside[1]);
  expect(owners(await enter(1))).toEqual([ann]);
});

test("places are split evenly, whatever the crowd sizes", async () => {
  await send(ann, 100);
  await send(ben, 5);
  await send(cat, 50);
  expect(owners(await enter(6)).sort()).toEqual([ann, ann, ben, ben, cat, cat]);
});

test("nobody is left out when more people wait than there are places", async () => {
  for (const owner of [ann, ben, cat, dan]) await send(owner, 25);
  const inside = await enter(3);
  const order = owners(inside);
  for (let i = 0; i < 5; i++) {
    await leave(inside.shift()!);
    const [next] = await enter(1);
    inside.push(next);
    order.push(next.run.owner_id);
  }
  expect(order).toEqual([ann, ben, cat, dan, ann, ben, cat, dan]);
});

test("a place goes to whoever has fewer visitors inside, even right after their turn", async () => {
  await send(ann, 100);
  await enter(2);
  await send(ben, 5);
  const [quick] = await enter(1);
  expect(quick.run.owner_id).toBe(ben);
  await leave(quick);
  expect(owners(await enter(1))).toEqual([ben]);
});

test("one person alone uses every place, in seat order", async () => {
  await send(ann, 10);
  expect((await enter(6)).map((job) => job.seat)).toEqual([1, 2, 3, 4, 5, 6]);
});

test("visitors lost in a crash do not count as inside", async () => {
  await send(ann, 10);
  await enter(2);
  await db().query("update visits set lease_until = now() - interval '1 second' where seat < 3");
  await send(ben, 10);
  const [back] = await enter(1);
  expect(back).toMatchObject({ seat: 1, attempts: 2, run: { owner_id: ann } });
  expect(owners(await enter(1))).toEqual([ben]);
});

test("simultaneous claims share the free places between owners", async () => {
  await send(ann, 100);
  await send(ben, 5);
  const jobs = await Promise.all(Array.from({ length: 8 }, async () => (await claim())!));
  expect(owners(jobs).sort()).toEqual([ann, ann, ann, ann, ben, ben, ben, ben]);
});

test("a new arrival cannot jump ahead of someone already waiting with nobody inside", async () => {
  await send(ann, 100);
  const [first] = await enter(1);
  await leave(first);
  await send(ben, 5);
  expect(owners(await enter(1))).toEqual([ann]);
});
