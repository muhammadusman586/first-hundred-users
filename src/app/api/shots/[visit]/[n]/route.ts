import { account, unauthorized } from "@/lib/account";
import { rows } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";
import { shotDays } from "@/lib/policy";
import { readShot } from "@/lib/shots";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ visit: string; n: string }> },
) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { visit, n } = await params;
  if (!isId(visit) || !/^\d{1,3}$/.test(n)) return problem("Not found", 404);
  const [found] = await rows<{ run_id: string; gone: boolean; days: number | null }>(
    "select v.run_id, r.shots_deleted_at is not null as gone, r.shots_deleted_after as days from visits v join runs r on r.id=v.run_id where v.id = $1 and r.owner_id=$2",
    [visit, owner],
  );
  if (found?.gone) {
    const days = found.days ?? shotDays;
    return problem(
      `The screenshot retention period was ${days} ${days === 1 ? "day" : "days"}.`,
      410,
    );
  }
  const image = found && (await readShot(found.run_id, visit, Number(n)));
  if (!image) return problem("Not found", 404);
  return new Response(new Uint8Array(image), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
