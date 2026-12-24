import { db, rows } from "../lib/db";
import { shotDays } from "../lib/policy";
import { dropShots } from "../lib/shots";

export async function expireShots() {
  const due = await rows<{ id: string }>(
    `select id from runs where shots_expire and shots_deleted_at is null
      and status in ('done', 'stopped', 'failed') and finished_at <= now() - make_interval(days => $1)`,
    [shotDays],
  );
  for (const { id } of due) {
    try {
      await dropShots(id);
      await db().query("update runs set shots_deleted_at = now() where id = $1", [id]);
    } catch (error) {
      console.error(
        `Could not delete the screenshots of visit ${id}: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}

export const expireSiteVisits = () =>
  db().query("delete from site_visits where created_at <= now() - interval '24 hours'");
