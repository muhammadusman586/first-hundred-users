import type { PoolClient } from "pg";
import { compareIssues } from "./compare";
import { rows } from "./db";
import { problem } from "./http";
import { repeatRun, startRun } from "./runs";
import type { Issue, Persona, Run } from "./types";
import { withOwnerLock } from "./visitLimits";

type Settings = Pick<Run, "id" | "url" | "goal" | "crowd" | "budget" | "may_submit">;
type Saved = Settings & { personas: Persona[] };

export function saveCheck(owner: string, id: string) {
  return withOwnerLock(owner, async (client) => {
    const {
      rows: [run],
    } = await client.query<Run & { seats: number }>(
      "select r.*, (select count(*)::int from visits where run_id = r.id) as seats from runs r where r.id = $1 and r.owner_id = $2 for update",
      [id, owner],
    );
    if (!run) return problem("Visit not found.", 404);
    if (run.status !== "done" || run.changed_limit || run.crowd < 2 || run.crowd !== run.seats)
      return problem("Choose a finished crowd visit.", 409);
    const {
      rows: [check],
    } = await client.query<{ id: string }>(
      `
      insert into release_checks (owner_id, url, goal, crowd, may_submit, budget, personas)
      select r.owner_id, r.url, r.goal, r.crowd, r.may_submit, r.budget, jsonb_agg(v.persona order by v.seat)
      from runs r join visits v on v.run_id = r.id
      where r.id = $1 and r.owner_id = $2
      group by r.id having count(*) = r.crowd
      on conflict do nothing returning id`,
      [id, owner],
    );
    if (!check)
      return problem(
        "This website and goal are already saved. Open Release checks on Overview.",
        409,
      );
    await client.query("update runs set release_check_id = $3 where id = $1 and owner_id = $2", [
      id,
      owner,
      check.id,
    ]);
    return Response.json(check, { status: 201 });
  });
}

export function removeCheck(owner: string, id: string) {
  return withOwnerLock(owner, async (client) => {
    const result = await client.query(
      "delete from release_checks where id = $1 and owner_id = $2",
      [id, owner],
    );
    return result.rowCount
      ? new Response(null, { status: 204 })
      : problem("Release check not found.", 404);
  });
}

export async function getCheck(owner: string, id: string) {
  return (
    await rows<Pick<Settings, "url" | "crowd" | "budget">>(
      "select url, crowd, budget from release_checks where id = $1 and owner_id = $2",
      [id, owner],
    )
  )[0];
}

export async function repeatCheck(owner: string, id: string, client: PoolClient) {
  const {
    rows: [check],
  } = await client.query<Saved & { latest: string | null }>(
    `
      select c.*, (select id from runs where release_check_id = c.id and owner_id = $2 and status = 'done' order by created_at desc limit 1) as latest
      from release_checks c where c.id = $1 and c.owner_id = $2 for share`,
    [id, owner],
  );
  if (!check) return;
  if (check.latest) return repeatRun(owner, check.latest, client);
  return startRun(owner, { ...check, maySubmit: check.may_submit }, client, check);
}

type Last = { id: string; at: string; reached: number };
type Counts = { new: number; still: number; gone: number; uncertain: number };
export type ReleaseCheck = Settings & {
  last: Last | null;
  previous: number | null;
  changes: Counts | null;
};
type Row = Omit<ReleaseCheck, "changes"> & { before: string | null };

export async function releaseChecks(owner: string): Promise<ReleaseCheck[]> {
  const checks = await rows<Row>(
    `
      select c.id, c.url, c.goal, c.crowd, c.budget, c.may_submit,
        case when r.id is not null then json_build_object('id', r.id, 'at', coalesce(r.finished_at, r.created_at),
          'reached', (select count(*) from visits where run_id = r.id and status = 'reached')) end as last,
        b.id as before, case when b.id is not null then (select count(*)::int from visits where run_id = b.id and status = 'reached') end as previous
      from release_checks c
      left join lateral (select id, previous_id, finished_at, created_at from runs
        where owner_id = $1 and release_check_id = c.id and status = 'done' order by created_at desc limit 1) r on true
      left join runs b on b.id = r.previous_id and b.owner_id = $1 and b.status = 'done'
      where c.owner_id = $1 order by c.created_at desc`,
    [owner],
  );
  const ids = checks.flatMap((c) => (c.before && c.last ? [c.before, c.last.id] : []));
  if (!ids.length) return checks.map(({ before, ...c }) => ({ ...c, changes: null }));
  type Note = Parameters<typeof compareIssues>[2][number];
  const [issues, notes] = await Promise.all([
    rows<Issue & { run_id: string }>(
      `select i.* from issues i join runs r on r.id = i.run_id where r.owner_id = $1 and r.id = any($2::uuid[])`,
      [owner, ids],
    ),
    rows<Note & { run_id: string }>(
      `select v.run_id, v.seat, s.visit_id, s.n, s.page, s.target, s.snag, s.snag_kind
      from steps s join visits v on v.id = s.visit_id join runs r on r.id = v.run_id
      where r.owner_id = $1 and r.id = any($2::uuid[])`,
      [owner, ids],
    ),
  ]);
  const byRun = <T extends { run_id: string }>(records: T[]) => {
    const groups = new Map<string, T[]>();
    for (const item of records) {
      const group = groups.get(item.run_id);
      if (group) group.push(item);
      else groups.set(item.run_id, [item]);
    }
    return (id: string) => groups.get(id) ?? [];
  };
  const findings = byRun(issues),
    steps = byRun(notes);
  return checks.map(({ before, ...check }) => {
    const after = check.last?.id;
    if (!before || !after) return { ...check, changes: null };
    const groups = compareIssues(findings(before), findings(after), steps(before), steps(after));
    return {
      ...check,
      changes: {
        new: groups.new.length,
        still: groups.still.length,
        gone: groups.gone.length,
        uncertain: groups.uncertain.length + groups.unreached.length,
      },
    };
  });
}
