import { getRun } from "@/lib/runs";
import { account, unauthorized } from "@/lib/account";
import { db, tell } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  if (!isId(id) || !(await getRun(owner, id))) return problem("Not found", 404);
  await db().query(
    "update visits v set status = 'stopped', lease_until = null from runs r where r.id = v.run_id and r.id = $1 and r.owner_id=$2 and r.status = 'visiting' and v.status in ('waiting', 'visiting')",
    [id, owner],
  );
  await tell(id);
  return new Response(null, { status: 204 });
}
