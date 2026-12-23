import { account, unauthorized } from "@/lib/account";
import { readFile } from "node:fs/promises";
import { rows } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";
import { shotDays } from "@/lib/policy";
import { shotPath } from "@/lib/shots";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ visit: string; n: string }> },
) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { visit, n } = await params;
  if (!isId(visit) || !/^\d{1,3}$/.test(n)) return problem("Not found", 404);
  const [found] = await rows<{ run_id: string; gone: boolean }>(
    "select v.run_id, r.shots_deleted_at is not null as gone from visits v join runs r on r.id=v.run_id where v.id = $1 and r.owner_id=$2",
    [visit, owner],
  );
  if (found?.gone)
    return problem(`Screenshots are deleted ${shotDays} days after a visit ends.`, 410);
  const image =
    found && (await readFile(shotPath(found.run_id, visit, Number(n))).catch(() => null));
  if (!image) return problem("Not found", 404);
  return new Response(new Uint8Array(image), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
