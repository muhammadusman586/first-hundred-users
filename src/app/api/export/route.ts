import { account, unauthorized } from "@/lib/account";
import { db } from "@/lib/db";
import { fromOutside, problem } from "@/lib/http";
import { preferences } from "@/lib/settings";

const sections = {
  visits: `select id,url,goal,crowd,may_submit,status,budget,cost,title,problem,created_at,finished_at,
 previous_id,source_visit,source_issue,changed_limit,stop_reason,release_check_id
 from runs where owner_id=$1`,
  visitors: `select v.id,v.run_id,v.seat,v.persona,v.status,v.ending,v.last_page,v.started_at,v.finished_at,
 v.goal_outcome,v.failure_reason from visits v join runs r on r.id=v.run_id where r.owner_id=$1`,
  steps: `select s.visit_id,s.n,s.page,s.title,s.thought,s.patience,s.action,s.target,s.box,s.result,s.snag,s.snag_kind,s.at
 from steps s join visits v on v.id=s.visit_id join runs r on r.id=v.run_id where r.owner_id=$1`,
  problems: `select i.id,i.run_id,i.rank,i.title,i.why,i.fix,i.page,i.evidence,i.visitors,i.stopped,
 i.suggested_rank,i.review,i.reviewed_at from issues i join runs r on r.id=i.run_id where r.owner_id=$1`,
  releaseChecks: `select id,url,goal,crowd,may_submit,budget,personas,created_at from release_checks where owner_id=$1`,
};

async function* download(owner: string) {
  const client = await db().connect();
  try {
    await client.query("begin isolation level repeatable read read only");
    const settings = await preferences(owner, client);
    yield `{"screenshots":"Screenshots are excluded.","preferences":${JSON.stringify(settings)}`;
    for (const [name, sql] of Object.entries(sections)) {
      await client.query(`declare records no scroll cursor for ${sql}`, [owner]);
      yield `,"${name}":[`;
      let first = true;
      while (true) {
        const { rows } = await client.query("fetch forward 64 from records");
        if (!rows.length) break;
        yield (first ? "" : ",") + rows.map((row) => JSON.stringify(row)).join(",");
        first = false;
      }
      await client.query("close records");
      yield "]";
    }
    yield "}";
  } finally {
    try {
      await client.query("rollback");
    } finally {
      client.release();
    }
  }
}

export async function GET(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const chunks = download(owner);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await chunks.next();
      if (chunk.done) controller.close();
      else controller.enqueue(encoder.encode(chunk.value));
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="first-hundred-users.json"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
