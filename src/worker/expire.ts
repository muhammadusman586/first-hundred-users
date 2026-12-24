import { db, rows } from "../lib/db";
import { shotDays } from "../lib/policy";
import { dropShots } from "../lib/shots";

export async function expireShots() {
  const due = await rows<{ id: string; days: number }>(
    `select id,coalesce(p.shot_days,$1::integer) as days from runs left join preferences p using(owner_id) where shots_expire and shots_deleted_at is null
      and status in ('done', 'stopped', 'failed') and finished_at <= now() - make_interval(days => coalesce(p.shot_days,$1::integer))`,
    [shotDays],
  );
  for (const { id, days } of due) {
    try {
      await dropShots(id);
      await db().query(
        "update runs set shots_deleted_at = now(), shots_deleted_after=$2 where id = $1",
        [id, days],
      );
    } catch (error) {
      console.error(
        `Could not delete the screenshots of visit ${id}: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}

export const expireSiteVisits = () =>
  db().query("delete from site_visits where created_at <= now() - interval '24 hours'");
