import { keyStatus } from "@/lib/keys";
import { account, unauthorized } from "@/lib/account";
import { z } from "zod";
import { requireProof } from "@/lib/siteProof";
import { readUrl } from "@/lib/guard";
import { fromOutside, isId, problem } from "@/lib/http";
import { options, without } from "@/lib/limits";
import { visitBudget } from "@/lib/policy";
import { snapshot } from "@/lib/views";
import { startVisit } from "@/lib/visitLimits";

const input = z
  .object({ issue: z.uuid(), visit: z.uuid(), change: z.enum(["hands", "sight", "line"]) })
  .strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const data = isId(id) ? await snapshot(owner, id) : undefined;
  if (!data) return problem("Not found", 404);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem("Choose a visitor and one available change.", 400);
  const { issue, visit, change } = parsed.data;
  const seat = data.seats.find((s) => s.id === visit);
  const point = data.issues.find((i) => i.id === issue)?.evidence.find((e) => e.visit === visit);
  if (
    data.run.status !== "done" ||
    !seat ||
    !point ||
    !["reached", "left"].includes(seat.status) ||
    !options(seat.persona).includes(change)
  )
    return problem("Choose an affected visitor with this limit.", 409);
  if (!(await keyStatus(owner)))
    return problem("Add your OpenAI API key in Settings before starting a visit.", 409);
  const url = readUrl(data.run.url);
  const denied = await requireProof(owner, url);
  if (denied) return denied;
  const budget = Math.min(data.run.budget, visitBudget(1));
  return startVisit(owner, url, { crowd: 1, budget }, async (client) => {
    const {
      rows: [next],
    } = await client.query<{ id: string }>(
      `
    with source as (
      select r.* from runs r join visits v on v.run_id = r.id join issues i on i.run_id = r.id
      where r.id = $1 and r.owner_id = $7 and v.id = $2 and i.id = $3 and r.status = 'done' for share
    ), next_run as (
      insert into runs (url,goal,crowd,may_submit,budget,source_visit,source_issue,changed_limit,owner_id,shots_expire)
      select url,goal,1,may_submit,least(budget,$4),$2,$3,$5,owner_id,true from source returning id
    )
    insert into visits (run_id,seat,persona) select id,1,$6::jsonb from next_run returning run_id as id`,
      [
        id,
        visit,
        issue,
        visitBudget(1),
        change,
        JSON.stringify(without(seat.persona, change)),
        owner,
      ],
    );
    return next;
  });
}
