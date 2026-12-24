import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { removeRuns } from "@/lib/runs";

export async function DELETE(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  return Response.json({ deleted: await removeRuns(owner) });
}
