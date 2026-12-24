import { account, unauthorized } from "@/lib/account";
import { getRun } from "@/lib/runs";
import { rows } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";
import { dropShots } from "@/lib/shots";
import { snapshot } from "@/lib/views";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const found = isId(id) && (await snapshot(owner, id));
  return found ? Response.json(found) : problem("Not found", 404);
}

export async function DELETE(request: Request, { params }: Context) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  if (!isId(id) || !(await getRun(owner, id))) return problem("Not found", 404);
  const gone = await rows(
    `with removed as (delete from runs where id = $1 and owner_id=$2 and (status in ('reading', 'done', 'stopped', 'failed')
      or (status = 'visiting' and not exists (select 1 from visits where run_id = runs.id and status in ('waiting', 'visiting')))) returning owner_id,created_at,cost,status)
    insert into deleted_visit_usage (owner_id,created_at,cost,finished)
    select owner_id,created_at,cost,status = 'done' from removed returning owner_id`,
    [id, owner],
  );
  if (!gone.length) return problem("Stop the visit before deleting it.", 409);
  await dropShots(id);
  return new Response(null, { status: 204 });
}
