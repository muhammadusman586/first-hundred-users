import { z } from "zod";
import { finishedRun } from "./runs";
import { hasLocalShots } from "./shots";
import { db, rows } from "./db";
import { shotDays } from "./policy";
import { crowdLimit, withOwnerLock } from "./visitLimits";

export const changes = z
  .strictObject({
    crowd: z.literal([5, 10, 25, 50, 100]).optional(),
    shotDays: z.literal([1, 7, 14]).optional(),
  })
  .refine((input) => input.crowd !== undefined || input.shotDays !== undefined);

export async function preferences(
  owner: string,
  client: Pick<import("pg").PoolClient, "query"> = db(),
) {
  const {
    rows: [stored],
  } = await client.query<{ crowd: number; shot_days: number }>(
    "select crowd, shot_days from preferences where owner_id=$1",
    [owner],
  );
  return {
    crowd: Math.min(stored?.crowd ?? 5, (await crowdLimit(owner, client)) ?? 100),
    shotDays: stored?.shot_days ?? shotDays,
  };
}

export function updatePreferences(owner: string, input: z.infer<typeof changes>) {
  return withOwnerLock(owner, async (client) => {
    const result = await client.query(
      `
 insert into preferences(owner_id,crowd,shot_days)
 select $1,coalesce($2::integer,5),coalesce($3::integer,$4)
 where not exists(select 1 from closed_accounts where owner_id=$1)
 on conflict(owner_id) do update set crowd=coalesce($2,preferences.crowd),shot_days=coalesce($3,preferences.shot_days)`,
      [owner, input.crowd, input.shotDays, shotDays],
    );
    return result.rowCount ? preferences(owner, client) : null;
  });
}

export async function finishedVisits(owner: string) {
  const [summary] = await rows<{
    visits: number;
    day: number;
    week: number;
    local: { id: string; week: boolean }[] | null;
  }>(
    `
   with finished as (
     select id,shots_expire,shots_deleted_at,finished_at from runs
     where owner_id=$1 and ${finishedRun}
   ), eligible as materialized (
     select id,finished_at <= now()-interval '7 days' as week,
       exists(select 1 from visits v join shots s on s.visit_id=v.id where v.run_id=f.id) as saved
     from finished f where shots_expire and shots_deleted_at is null
       and finished_at <= now()-interval '1 day'
   )
   select (select count(*)::int from finished) as visits,
     count(*) filter(where saved)::int as day,
     count(*) filter(where saved and week)::int as week,
     json_agg(json_build_object('id',id,'week',week)) filter(where not saved) as local
   from eligible`,
    [owner],
  );
  const olderThan = { 1: summary.day, 7: summary.week };
  for (const run of summary.local ?? []) {
    if (!(await hasLocalShots(run.id))) continue;
    olderThan[1]++;
    if (run.week) olderThan[7]++;
  }
  return { visits: summary.visits, olderThan };
}
