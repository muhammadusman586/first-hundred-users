import { account, unauthorized } from "@/lib/account";
import { rows } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";
import { dropShots } from "@/lib/shots";
import { snapshot } from "@/lib/views";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  if (!(await account())) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const found = isId(id) && (await snapshot(id));
  return found ? Response.json(found) : problem("Not found", 404);
}

export async function DELETE(request: Request, { params }: Context) {
  if (!(await account())) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  if (!isId(id)) return problem("Not found", 404);
  const gone = await rows(
    "delete from runs where id = $1 and status in ('done', 'stopped', 'failed') returning id",
    [id],
  );
  if (!gone.length) return problem("Stop the visit before deleting it.", 409);
  await dropShots(id);
  return new Response(null, { status: 204 });
}
