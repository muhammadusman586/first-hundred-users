import { getRun, stopRun } from "@/lib/runs";
import { account, unauthorized } from "@/lib/account";
import { tell } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  if (!isId(id) || !(await getRun(owner, id))) return problem("Not found", 404);
  await stopRun(owner, id, new URL(request.url).searchParams.get("only") !== "visitors");
  await tell(id);
  return new Response(null, { status: 204 });
}
