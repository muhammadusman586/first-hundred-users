import { issueTotals, reviewOrder } from "./issueQueries";
import { rows } from "./db";
import { getRun } from "./runs";
import type { Issue, Run, Step, Visit } from "./types";

export type Seat = Omit<Visit, "attempts" | "run_id"> & { steps: number; thought: string | null };
export type Pair = {
  original: Visit;
  title: string;
  rank: number;
  evidence: Step;
  before: Step[];
  after: Step[];
};

export type Snapshot = {
  pair?: Pair;
  run: Run;
  seats: Seat[];
  pages: { page: string; visitors: number }[];
  issues: Issue[];
  away: boolean;
};

export type PastRun = Pick<Run, "id" | "url" | "goal" | "crowd" | "status" | "created_at"> & {
  reached: number;
  gaveUp: number;
  top: string | null;
  issues: number;
};

export async function snapshot(owner: string, id: string): Promise<Snapshot | undefined> {
  const [run, seats, pages, issues, [worker]] = await Promise.all([
    getRun(owner, id),
    rows<Seat>(
      `select v.id, v.seat, v.persona, v.status, v.goal_outcome, v.ending, v.last_page, coalesce(s.n, 0) as steps, s.thought,
      (select shots_deleted_at is not null from runs where id = v.run_id) as shots_gone,
      (select shots_deleted_after from runs where id = v.run_id) as shots_deleted_after
      from visits v left join lateral (select n, thought from steps where visit_id = v.id order by n desc limit 1) s on true
      where v.run_id = $1 and v.run_id in (select id from runs where owner_id=$2) order by v.seat`,
      [id, owner],
    ),
    rows<Snapshot["pages"][number]>(
      "select s.page, count(distinct s.visit_id)::int as visitors from steps s join visits v on v.id = s.visit_id where v.run_id = $1 and v.run_id in (select id from runs where owner_id=$2) group by s.page order by avg(s.n)",
      [id, owner],
    ),
    rows<Issue>(
      `select i.id, i.review, i.reviewed_at, i.rank, i.title, i.why, i.fix, i.page, i.visitors, i.stopped, i.suggested_rank, coalesce((
      select jsonb_agg(e.item || jsonb_build_object('snag', s.snag, 'thought', s.thought, 'box', s.box) order by e.position)
      from jsonb_array_elements(i.evidence) with ordinality as e(item, position)
      left join visits v on v.run_id = i.run_id and v.id = (e.item->>'visit')::uuid
      left join steps s on s.visit_id = v.id and s.n = (e.item->>'n')::int
    ), '[]'::jsonb) as evidence from issues i where run_id = $1 and run_id in (select id from runs where owner_id=$2) order by ${reviewOrder}, rank`,
      [id, owner],
    ),
    rows<{ away: boolean }>(
      `select created_at < now() - interval '45 seconds' and not exists (
        select 1 from worker_seen where at > now() - interval '45 seconds'
      ) as away from runs where id = $1 and owner_id = $2 and status in ('visiting', 'reading')`,
      [id, owner],
    ),
  ]);
  if (!run) return;
  const result: Snapshot = { run, seats, pages, issues, away: worker?.away ?? false };
  if (
    run.source_visit &&
    run.source_issue &&
    seats[0] &&
    !["visiting", "reading"].includes(run.status)
  ) {
    const [source] = await rows<Issue & { run_id: string }>(
      "select run_id,rank,title,evidence from issues where id = $1 and run_id in (select id from runs where owner_id=$2)",
      [run.source_issue, owner],
    );
    const point = source?.evidence.find((e) => e.visit === run.source_visit);
    if (point) {
      const [before, after] = await Promise.all([
        replay(owner, source.run_id, run.source_visit),
        replay(owner, id, seats[0].id),
      ]);
      const evidence = before?.steps.find((s) => s.n === point.n);
      if (before && after && evidence)
        result.pair = {
          original: before.visit,
          title: source.title,
          rank: source.rank,
          evidence,
          before: before.steps,
          after: after.steps,
        };
    }
  }
  return result;
}

export const pastRuns = (owner: string) =>
  rows<PastRun>(
    `select r.id, r.url, r.goal, r.crowd, r.status, r.created_at,
  (select count(*)::int from visits where run_id = r.id and status = 'reached') as reached,
  (select count(*)::int from visits where run_id = r.id and status = 'left') as "gaveUp",
  ${issueTotals}
  from runs r where r.owner_id=$1 order by r.created_at desc limit 20`,
    [owner],
  );

export async function replay(owner: string, runId: string, visitId: string) {
  const [[visit], steps] = await Promise.all([
    rows<Visit>(
      "select v.*, r.shots_deleted_after, r.shots_deleted_at is not null as shots_gone from visits v join runs r on r.id=v.run_id where v.id = $1 and v.run_id = $2 and r.owner_id=$3",
      [visitId, runId, owner],
    ),
    rows<Step>(
      "select s.* from steps s join visits v on v.id=s.visit_id join runs r on r.id=v.run_id where v.id=$1 and r.id=$2 and r.owner_id=$3 order by s.n",
      [visitId, runId, owner],
    ),
  ]);
  return visit && { visit, steps };
}
