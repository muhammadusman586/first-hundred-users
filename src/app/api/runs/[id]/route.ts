import { account, unauthorized } from "@/lib/account";
import { getRun, removeRuns } from "@/lib/runs";
import { fromOutside, isId, problem } from "@/lib/http";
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
  if (!(await removeRuns(owner, id))) return problem("Stop the visit before deleting it.", 409);
  return new Response(null, { status: 204 });
}
