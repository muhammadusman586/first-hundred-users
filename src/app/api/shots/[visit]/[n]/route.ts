import { account, unauthorized } from "@/lib/account";
import { readFile } from "node:fs/promises";
import { rows } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";
import { shotPath } from "@/lib/shots";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ visit: string; n: string }> },
) {
  if (!(await account())) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { visit, n } = await params;
  if (!isId(visit) || !/^\d{1,3}$/.test(n)) return problem("Not found", 404);
  const [found] = await rows<{ run_id: string }>("select run_id from visits where id = $1", [
    visit,
  ]);
  const image =
    found && (await readFile(shotPath(found.run_id, visit, Number(n))).catch(() => null));
  if (!image) return problem("Not found", 404);
  return new Response(new Uint8Array(image), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, max-age=60",
      "x-content-type-options": "nosniff",
    },
  });
}
