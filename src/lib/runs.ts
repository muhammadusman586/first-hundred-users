import { dropShots } from "./shots";
import type { PoolClient } from "pg";
import { withOwnerLock } from "./visitLimits";
import { cache } from "react";
import { db, rows } from "./db";
import { limitNote, visitBudget } from "./policy";
import { makeCrowd } from "./personas";
import type { Persona, Run } from "./types";

export async function startRun(
  owner: string,
  input: {
    url: string;
    goal: string;
    crowd: number;
    maySubmit: boolean;
    budget?: number;
  },
  client?: PoolClient,
  saved?: { id: string; personas: Persona[] },
): Promise<Run> {
  if (!client) return withOwnerLock(owner, (tx) => startRun(owner, input, tx, saved));
  const {
    rows: [run],
  } = await client.query(
    "insert into runs (url, goal, crowd, may_submit, budget, owner_id, shots_expire, release_check_id) values ($1,$2,$3,$4,$5,$6,true,$7) returning *",
    [
      input.url,
      input.goal,
      input.crowd,
      input.maySubmit,
      input.budget ?? visitBudget(input.crowd),
      owner,
      saved?.id,
    ],
  );
  await client.query(
    "insert into visits (run_id, seat, persona) select $1, ordinality, value from jsonb_array_elements($2::jsonb) with ordinality",
    [run.id, JSON.stringify(saved?.personas ?? makeCrowd(input.crowd))],
  );
  return run as Run;
}

export const getRun = cache(
  async (owner: string, id: string) =>
    (await rows<Run>("select * from runs where id = $1 and owner_id = $2", [id, owner]))[0],
);

export async function repeatRun(
  owner: string,
  id: string,
  client: PoolClient | ReturnType<typeof db> = db(),
) {
  const {
    rows: [run],
  } = await client.query<Run>(
    `
    with original as (
      select * from runs where id = $1 and owner_id = $2 and status = 'done' for share
    ), next_run as (
      insert into runs (previous_id, url, goal, crowd, may_submit, budget, owner_id, shots_expire, release_check_id)
      select id, url, goal, crowd, may_submit, budget, owner_id, true, release_check_id from original
      where (select array_agg(seat order by seat) from visits where run_id = original.id)
          = array(select generate_series(1, original.crowd))
      returning *
    ), new_visits as (
      insert into visits (run_id, seat, persona)
      select r.id, v.seat, v.persona from next_run r join visits v on v.run_id = r.previous_id
    )
    select * from next_run`,
    [id, owner],
  );
  return run;
}

export async function stopRun(owner: string, id: string, reading = false) {
  const client = await db().connect();
  try {
    await client.query("begin");
    const {
      rows: [run],
    } = await client.query<Run>(
      "select * from runs where id = $1 and owner_id = $2 and (status = 'visiting' or ($3 and status = 'reading')) for update",
      [id, owner, reading],
    );
    if (!run) {
      await client.query("rollback");
      return false;
    }
    if (run.status === "reading") {
      await client.query(
        "update runs set status = 'stopped', problem = $2, finished_at = now(), lease_until = null where id = $1",
        [id, "Stopped before the notes were summed up. The visitor replays are saved."],
      );
      await client.query("commit");
      return true;
    }
    await client.query(
      "update visits set status = 'stopped', lease_until = null where run_id = $1 and status in ('waiting', 'visiting')",
      [id],
    );
    const {
      rows: [seen],
    } = await client.query<{ inside: boolean }>(
      "select bool_or(last_page is not null) as inside from visits where run_id = $1",
      [id],
    );
    if (!seen?.inside)
      await client.query(
        "update runs set status = 'stopped', problem = $2, finished_at = now(), lease_until = null where id = $1",
        [id, run.cost >= run.budget ? limitNote(run.budget) : null],
      );
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export const finishedRun = "status in ('done','stopped','failed')";

export async function removeRuns(owner: string, id?: string) {
  const removed = await withOwnerLock(owner, async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `
 with removed as (
 delete from runs where owner_id=$1 and ($2::uuid is null or id=$2)
 and (${finishedRun} or
 ($2::uuid is not null and (status='reading' or
 (status='visiting' and not exists (select 1 from visits where run_id=runs.id and status in ('waiting','visiting'))))))
 returning id,owner_id,created_at,cost,status,crowd
 ), recorded as (
 insert into deleted_visit_usage (owner_id,created_at,cost,finished,crowd)
 select owner_id,created_at,cost,status='done',crowd from removed
 ) select id from removed`,
      [owner, id],
    );
    return rows;
  });
  for (const run of removed) await dropShots(run.id);
  return removed.length;
}
