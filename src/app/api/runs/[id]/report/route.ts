import { account, unauthorized } from "@/lib/account";
import { fromOutside, isId, problem } from "@/lib/http";
import { bugReport } from "@/lib/report";
import { replay, snapshot } from "@/lib/views";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const url = new URL(request.url);
  const data = isId(id) ? await snapshot(owner, id) : undefined;
  const issue = data?.issues.find((i) => i.id === url.searchParams.get("issue"));
  const point = issue?.evidence.find((e) => e.visit === url.searchParams.get("visit"));
  if (!data || !issue || issue.review === "dismissed" || !point)
    return problem("Problem not found.", 404);
  const record = await replay(owner, id, point.visit);
  const steps = record?.steps.filter((s) => s.n <= point.n);
  if (!record || !steps?.length || steps.at(-1)?.n !== point.n)
    return problem("Replay not found.", 404);
  const affected = new Set(issue.evidence.map((e) => e.visit));
  const people = data.seats.filter((s) => affected.has(s.id));
  const host = request.headers.get("host") ?? url.host;
  const address = `${url.protocol}//${host}/run/${id}/visitor/${point.visit}?step=${point.n}&issue=${issue.rank}`;
  return new Response(
    bugReport(data.run, issue, people, record.visit.persona.name, steps, address),
    {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    },
  );
}
