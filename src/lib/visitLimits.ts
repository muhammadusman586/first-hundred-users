import type { PoolClient } from "pg";
import { db, rows, withAdvisoryLock } from "./db";
import { practiceSite } from "./guard";
import { problem } from "./http";
import {
  dailyStarts,
  firstCrowd,
  firstCrowdNote,
  maxDailyCents,
  provenVisits,
  siteStarts,
} from "./policy";
import { wakeWorkers } from "./wake";

export async function dailyLimit(owner: string) {
  const [row] = await rows<{ daily_cents: number }>(
    "select daily_cents from visit_limits where owner_id=$1",
    [owner],
  );
  return row?.daily_cents ?? maxDailyCents;
}

export async function crowdLimit(owner: string, client: Pick<PoolClient, "query"> = db()) {
  const {
    rows: [{ finished }],
  } = await client.query<{ finished: number }>(
    `select ((select count(*) from runs where owner_id=$1 and status='done')
      + (select count(*) from deleted_visit_usage where owner_id=$1 and finished))::int as finished`,
    [owner],
  );
  return finished < provenVisits ? firstCrowd : undefined;
}

export const withOwnerLock = withAdvisoryLock;

function limited(error: string, date: Date) {
  const retryAt = new Date(Math.ceil(date.getTime() / 60000) * 60000).toISOString();
  return Response.json({ error, retryAt }, { status: 429 });
}

export const siteName = (url: URL) => url.hostname.replace(/\.$/, "").replace(/^www\./, "");

async function siteReset(client: PoolClient, site: string) {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1,0))", ["site:" + site]);
  const { rows } = await client.query<{ expires: Date }>(
    `select created_at + interval '24 hours' as expires from site_visits
      where site = $1 and created_at > statement_timestamp() - interval '24 hours'
      order by created_at desc offset $2 limit 1`,
    [site, siteStarts - 1],
  );
  return rows[0]?.expires;
}

async function rollingUsage(owner: string, budget: number, client: Pick<PoolClient, "query">) {
  const {
    rows: [usage],
  } = await client.query<{
    starts: number;
    spent: number;
    held: number;
    next_start: Date | null;
    next_spend: Date | null;
    closed: boolean;
    active: boolean;
    daily_cents: number;
    count_reset: Date | null;
    spend_reset: Date | null;
  }>(
    `
      with active as (
        select greatest(budget-cost,0) as held from runs
        where owner_id=$1 and status in ('visiting','reading')
      ), recent as (
        select created_at, cost from runs
        where owner_id=$1 and created_at > statement_timestamp() - interval '24 hours'
        union all
        select created_at, cost from deleted_visit_usage
        where owner_id=$1 and created_at > statement_timestamp() - interval '24 hours'
      ), usage as (
        select cost, created_at + interval '24 hours' as expires,
          row_number() over (order by created_at desc) as starts,
          sum(cost) over (order by created_at desc) as spent
        from recent
      ), settings as (
        select coalesce((select daily_cents from visit_limits where owner_id=$1), $2::integer) as daily_cents
      )
      select exists(select 1 from closed_accounts where owner_id=$1) as closed,
        exists(select 1 from active) as active,
        (select coalesce(sum(held),0) from active) as held,
        daily_cents,
        (select count(*)::int from recent) as starts,
        (select coalesce(sum(cost),0) from recent) as spent,
        (select min(expires) from usage) as next_start,
        (select min(expires) from usage where cost>0) as next_spend,
        (select max(expires) from usage where starts >= $3) as count_reset,
        (select max(expires) from usage where (spent + $4::numeric)*100 > daily_cents) as spend_reset
      from settings`,
    [owner, maxDailyCents, dailyStarts, budget],
  );

  return usage;
}

const monthStart = "date_trunc('month',statement_timestamp(),'UTC')";

export async function settingsUsage(owner: string) {
  const daily = await rollingUsage(owner, 0, db());
  const [month] = await rows<{ visits: number; visitors: number; cost: number }>(
    `
    select count(*)::int as visits, coalesce(sum(crowd),0)::int as visitors, coalesce(sum(cost),0) as cost
    from (
      select crowd,cost from runs where owner_id=$1 and created_at >= ${monthStart}
      union all
      select crowd,cost from deleted_visit_usage where owner_id=$1 and created_at >= ${monthStart}
    ) as monthly`,
    [owner],
  );
  return {
    starts: daily.starts,
    startLimit: dailyStarts,
    spent: daily.spent,
    held: daily.held,
    spendingLimit: daily.daily_cents / 100,
    nextStartAt: daily.count_reset ?? daily.next_start,
    nextBudgetAt: daily.next_spend,
    month,
  };
}

export async function startVisit(
  owner: string,
  url: URL,
  { crowd, budget }: { crowd: number; budget: number },
  create: (client: PoolClient) => Promise<{ id: string } | undefined>,
) {
  const response = await withOwnerLock(owner, async (client) => {
    await client.query(
      `delete from deleted_visit_usage where owner_id=$1 and not finished
        and created_at < ${monthStart} and created_at <= statement_timestamp() - interval '24 hours'`,
      [owner],
    );
    const usage = await rollingUsage(owner, budget, client);
    if (usage.closed) return problem("This account has been closed.", 403);
    if (usage.active)
      return problem(
        "You can run one visit at a time. Start again when your current visit and its report are finished.",
        429,
      );
    const most = await crowdLimit(owner, client);
    if (most && crowd > most) return problem(firstCrowdNote, 429);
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
      return limited(`You’ve started ${dailyStarts} visits in 24 hours.`, usage.count_reset);
    if (usage.spend_reset)
      return limited(
        `This visit would exceed your $${cap} spending limit for 24 hours.`,
        usage.spend_reset,
      );
    const site = practiceSite(url) ? undefined : siteName(url);
    const reset = site && (await siteReset(client, site));
    if (reset)
      return limited(
        `This website has had ${siteStarts} visits in 24 hours, the most we allow from everyone together.`,
        reset,
      );
    const run = await create(client);
    if (run && site) await client.query("insert into site_visits (site) values ($1)", [site]);
    return run
      ? Response.json({ id: run.id }, { status: 201 })
      : problem("Original visit unavailable.", 409);
  });
  if (response.ok) wakeWorkers();
  return response;
}
