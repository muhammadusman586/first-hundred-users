import { KeyError, VisitEnded } from "../lib/provider";
import { readKey, stopForKey } from "../lib/keys";
import type { Enter } from "../lib/browser";
import { db, rows, tell, withAdvisoryLock } from "../lib/db";
import { findIssues } from "../lib/findings";
import { isPublic, readUrl } from "../lib/guard";
import { limitNote } from "../lib/policy";
import { saveShot } from "../lib/shots";
import type { Issue, Run, Step, Visit } from "../lib/types";
import { visit } from "../lib/visit";

type OwnedRun = Run & { owner_id: string; grouping_attempts: number };

const attempts = 3;
const LEASE = "90 seconds";
const abandoned = "status = 'reading' and (lease_until is null or lease_until < now())";

export type Job = Visit & { run: OwnedRun };

export async function claim(): Promise<Job | undefined> {
  const {
    rows: [found],
  } = await withAdvisoryLock("queue:claim", (client) =>
    client.query<Visit>(`
    with turns as (
      select r.owner_id, max(v.started_at) as last_turn,
        count(*) filter (where v.status = 'visiting' and v.lease_until > statement_timestamp()) as inside
      from visits v join runs r on r.id = v.run_id
      where r.status = 'visiting' group by r.owner_id
    )
    update visits set status = 'visiting', attempts = attempts + 1, lease_until = statement_timestamp() + interval '${LEASE}', started_at = statement_timestamp()
    where id = (
      select v.id from visits v join runs r on r.id = v.run_id join turns t on t.owner_id = r.owner_id
      where r.status = 'visiting' and r.cost < r.budget
        and ((v.status = 'waiting' and (v.lease_until is null or v.lease_until <= statement_timestamp())) or (v.status = 'visiting' and v.lease_until < statement_timestamp() and v.attempts < ${attempts}))
      order by t.inside, coalesce(t.last_turn, r.created_at), r.created_at, v.seat limit 1 for update of v skip locked
    ) returning *`),
  );
  if (!found) return;
  await db().query("delete from steps where visit_id = $1", [found.id]);
  await db().query("delete from shots where visit_id = $1", [found.id]);
  const [run] = await rows<OwnedRun>("select * from runs where id = $1", [found.run_id]);
  if (!run) return;
  await tell(run.id);
  return { ...found, run };
}

export async function walk(enter: Enter, job: Job, signal?: AbortSignal) {
  const { run } = job;
  const mine = [job.id, job.attempts];
  const goOn = async () =>
    (
      await rows(
        "select 1 from visits v join runs r on r.id = v.run_id where v.id = $1 and v.attempts = $2 and v.status = 'visiting' and v.lease_until > now() and r.status = 'visiting' and r.cost < r.budget",
        mine,
      )
    ).length > 0;
  const end = (
    status: string,
    ending: string | null,
    page?: string,
    reason?: KeyError["reason"],
    outcome?: Visit["goal_outcome"],
  ) =>
    db().query(
      "update visits set status = $3, ending = $4, failure_reason = $6, goal_outcome = $7, last_page = coalesce($5, last_page), finished_at = now(), lease_until = null where id = $1 and attempts = $2 and status = 'visiting' and lease_until > now()",
      [...mine, status, ending, page ?? null, reason ?? null, outcome ?? null],
    );
  const beat = setInterval(() => {
    db()
      .query(
        `update visits set lease_until = now() + interval '${LEASE}' where id = $1 and attempts = $2 and status = 'visiting' and lease_until > now()`,
        mine,
      )
      .catch(() => {});
  }, 25_000);
  try {
    const home = readUrl(run.url);
    if (!(await isPublic(home))) throw new Error("That address is not on the public internet");
    const result = await visit(
      { read: () => readKey(run.owner_id), active: goOn, signal },
      enter,
      home,
      run.goal,
      job.persona,
      run.may_submit,
      {
        step: async (s, image) => {
          const client = await db().connect();
          try {
            await client.query("begin");
            const owned = await client.query(
              "select 1 from visits where id = $1 and attempts = $2 and status = 'visiting' and lease_until > now() for update",
              mine,
            );
            if (!owned.rowCount) {
              await client.query("rollback");
              return false;
            }
            await saveShot(job.id, s.n, image, client);
            await client.query(
              "insert into steps (visit_id, n, page, title, thought, patience, action, target, box, snag, snag_kind) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
              [
                job.id,
                s.n,
                s.page,
                s.title,
                s.thought,
                s.patience,
                s.action,
                s.target,
                s.box,
                s.snag,
                s.snag_kind,
              ],
            );
            await client.query("update visits set last_page = $2 where id = $1", [job.id, s.page]);
            await client.query("commit");
          } catch (error) {
            await client.query("rollback");
            throw error;
          } finally {
            client.release();
          }
          await tell(run.id);
          return true;
        },
        after: async (n, text) => {
          await db().query(
            "update steps s set result = $3 from visits v where s.visit_id = v.id and v.id = $1 and s.n = $2 and v.attempts = $4 and v.status = 'visiting' and v.lease_until > now()",
            [job.id, n, text, job.attempts],
          );
        },
        spent: async (cost) => {
          await db().query("update runs set cost = cost + $2 where id = $1", [run.id, cost]);
        },
        goOn,
      },
    );
    if (result)
      await end(result.status, result.ending, result.page, undefined, result.goal_outcome);
    else await end("stopped", null);
  } catch (error) {
    if (error instanceof VisitEnded) return void (await end("stopped", null));
    const failure = error instanceof KeyError ? error : null;
    console.error(`Visitor ${job.seat} could not finish (${failure?.reason ?? "visit error"}).`);
    if (failure?.stopsRun) return await stopForKey(run.owner_id, run.id, failure);
    if (job.attempts < attempts && (!failure || failure.transient))
      await db().query(
        "update visits set status = 'waiting', lease_until = now() + $3 * interval '1 millisecond' where id = $1 and attempts = $2 and status = 'visiting' and lease_until > now()",
        [...mine, failure?.retryAfter ?? 0],
      );
    else
      await end(
        "failed",
        failure?.message ??
          "This visitor could not finish after three tries. Check that the site opens and try again.",
        undefined,
        failure?.reason,
      );
  } finally {
    clearInterval(beat);
    await tell(run.id);
  }
}

export async function wrapUp() {
  await db().query(
    `update visits v set status = 'failed', ending = 'The browser stopped working', lease_until = null where status = 'visiting' and lease_until < now() and attempts >= ${attempts} and run_id in (select id from runs where owner_id is not null)`,
  );
  await db().query(
    "update visits v set status = 'stopped', lease_until = null from runs r where r.id = v.run_id and r.owner_id is not null and v.status in ('waiting','visiting') and (r.status <> 'visiting' or r.cost >= r.budget)",
  );
  const cutOff = await rows<{ id: string }>(
    `update runs set status = 'failed', problem = $1, finished_at = now(), lease_until = null
      where owner_id is not null and ${abandoned} and grouping_attempts >= ${attempts} returning id`,
    ["Summing up this visit was cut off three times. The visitor replays are saved."],
  );
  for (const { id } of cutOff) await tell(id);
  const [run] = await rows<OwnedRun>(`
    update runs set status = 'reading', grouping_attempts = grouping_attempts + 1, lease_until = now() + interval '${LEASE}' where id = (
      select r.id from runs r where r.owner_id is not null and (r.status = 'visiting' or (${abandoned}))
        and not exists (select 1 from visits v where v.run_id = r.id and v.status in ('waiting', 'visiting'))
      limit 1 for update skip locked
    ) returning *`);
  if (!run) return;
  await tell(run.id);
  const mine = [run.id, run.grouping_attempts];
  const owned = "id = $1 and grouping_attempts = $2 and status = 'reading'";
  const active = async () => (await rows(`select 1 from runs where ${owned}`, mine)).length > 0;
  const end = async (status: string, problem: string | null, reason: string | null = null) => {
    await db().query(
      `update runs set status = $3, problem = $4, stop_reason = $5, finished_at = now(), lease_until = null where ${owned}`,
      [...mine, status, problem, reason],
    );
    await tell(run.id);
  };
  const heartbeat = setInterval(() => {
    db()
      .query(`update runs set lease_until = now() + interval '${LEASE}' where ${owned}`, mine)
      .catch(() => {});
  }, 25_000);
  const ended = new AbortController();
  const guard = setInterval(async () => {
    if (!(await active().catch(() => true))) ended.abort();
  }, 1000);
  try {
    const visits = await rows<Visit & { failure_reason: string | null }>(
      "select * from visits where run_id = $1 order by seat",
      [run.id],
    );
    const full = run.cost >= run.budget ? limitNote(run.budget) : null;
    if (visits.every((v) => v.status === "stopped" && !v.last_page)) {
      return await end("stopped", full);
    }
    if (visits.every((v) => v.status === "failed" && v.failure_reason === "limited")) {
      return await end(
        "failed",
        "OpenAI kept rate limiting requests. No visitor could complete the test. Wait a few minutes, then start again.",
        "limited",
      );
    }
    if (visits.every((v) => ["failed", "stopped"].includes(v.status) && !v.last_page)) {
      const problem =
        visits.find((v) => v.status === "failed" && v.ending)?.ending ??
        "No visitor could open the site.";
      return await end("failed", problem);
    }
    const steps = await rows<Step>(
      "select s.* from steps s join visits v on v.id = s.visit_id where v.run_id = $1 order by v.seat, s.n",
      [run.id],
    );
    const previous = run.previous_id
      ? await rows<Issue>(
          "select i.* from issues i join runs r on r.id=i.run_id where i.run_id = $1 and r.owner_id=$2 order by i.rank",
          [run.previous_id, run.owner_id],
        )
      : [];
    if (full && steps.some((step) => step.snag)) {
      return await end("stopped", full);
    }
    const issues = await findIssues(
      {
        read: () => readKey(run.owner_id),
        active,
        signal: ended.signal,
        timeout: 240_000,
      },
      run.goal,
      visits,
      steps,
      previous,
      run.budget - run.cost,
      async (cost) => {
        await db().query("update runs set cost = cost + $2 where id = $1", [run.id, cost]);
      },
    );
    const client = await db().connect();
    try {
      await client.query("begin");
      const kept = await client.query(`select 1 from runs where ${owned} for update`, mine);
      if (!kept.rowCount) {
        await client.query("rollback");
        return;
      }
      await client.query("delete from issues where run_id = $1", [run.id]);
      for (const [i, x] of issues.entries())
        await client.query(
          "insert into issues (run_id, rank, title, why, fix, page, evidence, visitors, stopped, suggested_rank) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
          [
            run.id,
            i + 1,
            x.title,
            x.why,
            x.fix,
            x.page,
            JSON.stringify(x.evidence),
            x.visitors,
            x.stopped,
            x.suggested_rank,
          ],
        );
      await client.query(
        "update runs set status = 'done', problem = $2, finished_at = now(), lease_until = null where id = $1 and status = 'reading'",
        [run.id, full],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error instanceof VisitEnded) return;
    const failure = error instanceof KeyError ? error : null;
    console.error(`Problem grouping failed (${failure?.reason ?? "review error"}).`);
    if (!(await active())) return;
    if (failure?.stopsRun) return await stopForKey(run.owner_id, run.id, failure);
    if (failure?.transient && run.grouping_attempts < attempts) {
      await db().query(
        `update runs set lease_until = now() + $3 * interval '1 millisecond' where ${owned}`,
        [...mine, failure.retryAfter ?? 5000],
      );
      return;
    }
    return await end(
      "failed",
      failure
        ? failure.message
        : error instanceof Error && error.message === "Grouping limit"
          ? "There was not enough AI budget left to group these notes."
          : "Could not finish reviewing this visit. Check the visitor replays and try again.",
    );
  } finally {
    clearInterval(heartbeat);
    clearInterval(guard);
  }
  await tell(run.id);
}
