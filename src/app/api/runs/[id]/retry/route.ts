import { account, unauthorized } from "@/lib/account";
import { z } from "zod";
import { rows } from "@/lib/db";
import { isPublic, readUrl } from "@/lib/guard";
import { fromOutside, isId, problem } from "@/lib/http";
import { options, without } from "@/lib/limits";
import { visitBudget } from "@/lib/policy";
import { snapshot } from "@/lib/views";

const input = z
  .object({ issue: z.uuid(), visit: z.uuid(), change: z.enum(["hands", "sight", "line"]) })
  .strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await account())) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!isId(id) || !parsed.success)
    return problem("Choose a visitor and one available change.", 400);
  const { issue, visit, change } = parsed.data;
  const data = await snapshot(id);
  const seat = data?.seats.find((s) => s.id === visit);
  const point = data?.issues.find((i) => i.id === issue)?.evidence.find((e) => e.visit === visit);
  if (
    !data ||
    data.run.status !== "done" ||
    !seat ||
    !point ||
    !["reached", "left"].includes(seat.status) ||
    !options(seat.persona).includes(change)
  )
    return problem("Choose an affected visitor with this limit.", 409);
  if (!(await isPublic(readUrl(data.run.url))))
    return problem("Visitors cannot reach this site.", 400);
  const [next] = await rows<{ id: string }>(
    `
    with source as (
      select r.* from runs r join visits v on v.run_id = r.id join issues i on i.run_id = r.id
      where r.id = $1 and v.id = $2 and i.id = $3 and r.status = 'done' for share
    ), next_run as (
      insert into runs (url,goal,crowd,may_submit,budget,source_visit,source_issue,changed_limit)
      select url,goal,1,may_submit,least(budget,$4),$2,$3,$5 from source returning id
    )
    insert into visits (run_id,seat,persona) select id,1,$6::jsonb from next_run returning run_id as id`,
    [id, visit, issue, visitBudget(1), change, JSON.stringify(without(seat.persona, change))],
  );
  return next ? Response.json(next, { status: 201 }) : problem("Original visit unavailable.", 409);
}
