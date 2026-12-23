import { rows } from "./db";
import { getRun } from "./runs";
import type { Issue, Run, Step, Visit } from "./types";

export type Seat = Omit<Visit, "attempts" | "run_id"> & { steps: number; thought: string | null };
export type Snapshot = { run: Run; seats: Seat[]; pages: string[]; issues: Issue[] };
export type PastRun = Pick<Run, "id" | "url" | "goal" | "crowd" | "status" | "created_at"> & { reached: number; issues: number };

export async function snapshot(id: string): Promise<Snapshot | undefined> {
  const [run, seats, pages, issues] = await Promise.all([
    getRun(id),
    rows<Seat>(`select v.id, v.seat, v.persona, v.status, v.ending, v.last_page, coalesce(s.n, 0) as steps, s.thought
      from visits v left join lateral (select n, thought from steps where visit_id = v.id order by n desc limit 1) s on true
      where v.run_id = $1 order by v.seat`, [id]),
    rows<{ page: string }>("select s.page from steps s join visits v on v.id = s.visit_id where v.run_id = $1 group by s.page order by avg(s.n)", [id]),
    rows<Issue>("select * from issues where run_id = $1 order by rank", [id]),
  ]);
  return run && { run, seats, pages: pages.map((p) => p.page), issues };
}

export const pastRuns = () => rows<PastRun>(`select r.id, r.url, r.goal, r.crowd, r.status, r.created_at,
  (select count(*)::int from visits where run_id = r.id and status = 'reached') as reached,
  (select count(*)::int from issues where run_id = r.id) as issues
  from runs r order by r.created_at desc limit 20`);

export async function replay(runId: string, visitId: string) {
  const [[visit], steps] = await Promise.all([
    rows<Visit>("select * from visits where id = $1 and run_id = $2", [visitId, runId]),
    rows<Step>("select * from steps where visit_id = $1 order by n", [visitId]),
  ]);
  return visit && { visit, steps };
}
