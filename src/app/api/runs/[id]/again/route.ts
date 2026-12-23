import { keyStatus } from "@/lib/keys";
import { account, unauthorized } from "@/lib/account";
import { isPublic, readUrl } from "@/lib/guard";
import { fromOutside, isId, problem } from "@/lib/http";
import { getRun, repeatRun } from "@/lib/runs";
import { wakeWorkers } from "@/lib/wake";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const original = isId(id) && (await getRun(owner, id));
  if (!original) return problem("Visit not found.", 404);
  if (original.status !== "done") return problem("Choose a completed visit.", 409);
  let url: URL;
  try {
    url = readUrl(original.url);
  } catch {
    return problem("This visit has an invalid website address.", 400);
  }
  if (!(await isPublic(url)))
    return problem("Visitors can't reach this website on the public internet.", 400);
  if (!(await keyStatus(owner)))
    return problem("Add your OpenAI API key in Settings before starting a visit.", 409);
  const run = await repeatRun(owner, id);
  if (!run) return problem("The original crowd is no longer available.", 409);
  wakeWorkers();
  return Response.json({ id: run.id }, { status: 201 });
}
