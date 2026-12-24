import type { PoolClient } from "pg";
import { db, rows } from "./db";
import { problem } from "./http";
import { dailyStarts, maxDailyCents } from "./policy";
import { wakeWorkers } from "./wake";

export async function dailyLimit(owner: string) {
  const [row] = await rows<{ daily_cents: number }>(
    "select daily_cents from visit_limits where owner_id=$1",
    [owner],
  );
  return row?.daily_cents ?? maxDailyCents;
}

export async function withOwnerLock<T>(owner: string, work: (client: PoolClient) => Promise<T>) {
  const client = await db().connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [owner]);
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

function retryTime(date: Date) {
  return new Date(Math.ceil(date.getTime() / 60000) * 60000).toUTCString();
}

export async function startVisit(
  owner: string,
  budget: number,
  create: (client: PoolClient) => Promise<{ id: string } | undefined>,
) {
  const response = await withOwnerLock(owner, async (client) => {
    await client.query(
      "delete from deleted_visit_usage where owner_id=$1 and created_at <= statement_timestamp() - interval '24 hours'",
      [owner],
    );
    const {
      rows: [usage],
    } = await client.query<{
      active: boolean;
      daily_cents: number;
      count_reset: Date | null;
      spend_reset: Date | null;
    }>(
      `
      with recent as (
        select created_at, cost from runs
        where owner_id=$1 and created_at > statement_timestamp() - interval '24 hours'
        union all
        select created_at, cost from deleted_visit_usage
        where owner_id=$1 and created_at > statement_timestamp() - interval '24 hours'
      ), usage as (
        select created_at + interval '24 hours' as expires,
          row_number() over (order by created_at desc) as starts,
          sum(cost) over (order by created_at desc) as spent
        from recent
      ), settings as (
        select coalesce((select daily_cents from visit_limits where owner_id=$1), $2::integer) as daily_cents
      )
      select exists(select 1 from runs where owner_id=$1 and status in ('visiting','reading')) as active,
        daily_cents,
        (select max(expires) from usage where starts >= $3) as count_reset,
        (select max(expires) from usage where (spent + $4::numeric)*100 > daily_cents) as spend_reset
      from settings`,
      [owner, maxDailyCents, dailyStarts, budget],
    );
    if (usage.active)
      return problem(
        "You can run one visit at a time. Start again when your current visit and its report are finished.",
        429,
      );
    if (!usage.daily_cents)
      return problem(
        "Your $0 spending limit pauses new visits. Raise it in Settings to start again.",
        429,
      );
    const cap = (usage.daily_cents / 100).toFixed(2);
    if (budget > usage.daily_cents / 100)
      return problem(
        `This visit needs $${budget.toFixed(2)}, above your $${cap} spending limit for 24 hours. Choose a smaller crowd or raise the limit in Settings before starting.`,
        429,
      );
    if (usage.count_reset && (!usage.spend_reset || usage.count_reset >= usage.spend_reset))
      return problem(
        `You’ve started ${dailyStarts} visits in 24 hours. Try again at ${retryTime(usage.count_reset)}.`,
        429,
      );
    if (usage.spend_reset)
      return problem(
        `This visit would exceed your $${cap} spending limit for 24 hours. Try again at ${retryTime(usage.spend_reset)}.`,
        429,
      );
    const run = await create(client);
    return run
      ? Response.json({ id: run.id }, { status: 201 })
      : problem("Original visit unavailable.", 409);
  });
  if (response.ok) wakeWorkers();
  return response;
}
