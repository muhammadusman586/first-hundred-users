import type { Browser } from "playwright";
import { db, rows, tell } from "../lib/db";
import { findIssues } from "../lib/findings";
import { isPublic, readUrl } from "../lib/guard";
import { saveShot } from "../lib/shots";
import type { Issue, Run, Step, Visit } from "../lib/types";
import { visit } from "../lib/visit";

const LEASE = "90 seconds";

export async function claim(): Promise<(Visit & { run: Run }) | undefined> {
  const [found] = await rows<Visit>(`
    update visits set status = 'visiting', attempts = attempts + 1, lease_until = now() + interval '${LEASE}', started_at = now()
    where id = (
      select v.id from visits v join runs r on r.id = v.run_id
      where r.status = 'visiting' and r.cost < r.budget
        and (v.status = 'waiting' or (v.status = 'visiting' and v.lease_until < now() and v.attempts < 3))
      order by r.created_at, v.seat limit 1 for update of v skip locked
    ) returning *`);
  if (!found) return;
  await db().query("delete from steps where visit_id = $1", [found.id]);
  const [run] = await rows<Run>("select * from runs where id = $1", [found.run_id]);
  await tell(run.id);
  return { ...found, run };
}

export async function walk(browser: Browser, job: Visit & { run: Run }) {
  const { run } = job;
  const mine = [job.id, job.attempts];
  const end = (status: string, ending: string | null, page?: string) =>
    db().query("update visits set status = $3, ending = $4, last_page = coalesce($5, last_page), finished_at = now(), lease_until = null where id = $1 and attempts = $2 and status = 'visiting'", [...mine, status, ending, page ?? null]);
  const beat = setInterval(() => { db().query(`update visits set lease_until = now() + interval '${LEASE}' where id = $1 and attempts = $2 and status = 'visiting'`, mine).catch(() => {}); }, 25_000);
  try {
    const home = readUrl(run.url);
    if (!(await isPublic(home))) throw new Error("That address is not on the public internet");
    const result = await visit(browser, home, run.goal, job.persona, run.may_submit, {
      step: async (s, image) => {
        await saveShot(run.id, job.id, s.n, image);
        await db().query("insert into steps (visit_id, n, page, title, thought, patience, action, target, box, snag, snag_kind) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [job.id, s.n, s.page, s.title, s.thought, s.patience, s.action, s.target, s.box, s.snag, s.snag_kind]);
        await db().query("update visits set last_page = $2 where id = $1", [job.id, s.page]);
        await tell(run.id);
      },
      after: async (n, text) => { await db().query("update steps set result = $3 where visit_id = $1 and n = $2", [job.id, n, text]); },
      spent: async (cost) => { await db().query("update runs set cost = cost + $2 where id = $1", [run.id, cost]); },
      goOn: async () => (await rows("select 1 from visits v join runs r on r.id = v.run_id where v.id = $1 and v.attempts = $2 and v.status = 'visiting' and r.status = 'visiting' and r.cost < r.budget", mine)).length > 0,
    });
    if (result) await end(result.status, result.ending, result.page);
    else await end("stopped", null);
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0].slice(0, 200) : "Unknown problem";
    console.error(`Visitor ${job.seat} could not finish: ${message}`);
    if (job.attempts < 2) await db().query("update visits set status = 'waiting', lease_until = null where id = $1 and attempts = $2 and status = 'visiting'", mine);
    else await end("failed", message);
  } finally {
    clearInterval(beat);
    await tell(run.id);
  }
}

export async function wrapUp() {
  await db().query("update visits v set status = 'failed', ending = 'The browser stopped working', lease_until = null where status = 'visiting' and lease_until < now() and attempts >= 3");
  await db().query("update visits v set status = 'stopped' from runs r where r.id = v.run_id and v.status = 'waiting' and (r.status <> 'visiting' or r.cost >= r.budget)");
  const [run] = await rows<Run>(`
    update runs set status = 'reading', lease_until = now() + interval '3 minutes' where id = (
      select r.id from runs r where (r.status = 'visiting' or (r.status = 'reading' and r.lease_until < now()))
        and not exists (select 1 from visits v where v.run_id = r.id and v.status in ('waiting', 'visiting'))
      limit 1 for update skip locked
    ) returning *`);
  if (!run) return;
  await tell(run.id);
  try {
    const visits = await rows<Visit>("select * from visits where run_id = $1 order by seat", [run.id]);
    const full = run.cost >= run.budget ? `Stopped early at this visit's $${run.budget.toFixed(2)} AI limit.` : null;
    if (visits.every((v) => v.status === "stopped" && !v.last_page)) {
      await db().query("update runs set status = 'stopped', problem = $2, finished_at = now(), lease_until = null where id = $1", [run.id, full]);
      return void (await tell(run.id));
    }
    if (visits.every((v) => ["failed", "stopped"].includes(v.status) && !v.last_page)) throw new Error(visits.find((v) => v.ending)?.ending ?? "No visitor could open the site");
    const steps = await rows<Step>("select s.* from steps s join visits v on v.id = s.visit_id where v.run_id = $1 order by v.seat, s.n", [run.id]);
    const previous = run.previous_id ? await rows<Issue>("select * from issues where run_id = $1 order by rank", [run.previous_id]) : [];
    const { issues, cost } = await findIssues(run.goal, visits, steps, previous);
    const client = await db().connect();
    try {
      await client.query("begin");
      await client.query("delete from issues where run_id = $1", [run.id]);
      for (const [i, x] of issues.entries()) await client.query("insert into issues (run_id, rank, title, why, fix, page, evidence, visitors, stopped, suggested_rank) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [run.id, i + 1, x.title, x.why, x.fix, x.page, JSON.stringify(x.evidence), x.visitors, x.stopped, x.suggested_rank]);
      await client.query("update runs set status = 'done', cost = cost + $2, problem = $3, finished_at = now(), lease_until = null where id = $1", [run.id, cost, full]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    await db().query("update runs set status = 'failed', problem = $2, finished_at = now(), lease_until = null where id = $1", [run.id, error instanceof Error ? error.message.slice(0, 300) : "Unknown problem"]);
  }
  await tell(run.id);
}
