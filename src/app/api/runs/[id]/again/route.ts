import { getCheck, repeatCheck } from "@/lib/releaseChecks";
import { keyStatus } from "@/lib/keys";
import { account, unauthorized } from "@/lib/account";
import { requireProof } from "@/lib/siteProof";
import { readUrl } from "@/lib/guard";
import { fromOutside, isId, problem } from "@/lib/http";
import { getRun, repeatRun } from "@/lib/runs";
import { startVisit } from "@/lib/visitLimits";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const saved = new URL(request.url).searchParams.get("source") === "check";
  const original = isId(id) && (await (saved ? getCheck(owner, id) : getRun(owner, id)));
  if (!original) return problem("Visit not found.", 404);
  if ("status" in original && original.status !== "done")
    return problem("Choose a completed visit.", 409);
  let url: URL;
  try {
    url = readUrl(original.url);
  } catch {
    return problem("This visit has an invalid website address.", 400);
  }
  if (!(await keyStatus(owner)))
    return problem("Add your OpenAI API key in Settings before starting a visit.", 409);
  const denied = await requireProof(owner, url);
  if (denied) return denied;
  return startVisit(owner, url, original.budget, (client) =>
    saved ? repeatCheck(owner, id, client) : repeatRun(owner, id, client),
  );
}
