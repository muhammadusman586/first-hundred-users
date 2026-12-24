import { z } from "zod";
import { db } from "./db";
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
