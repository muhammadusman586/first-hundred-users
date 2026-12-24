import { z } from "zod";
import { account, unauthorized } from "@/lib/account";
import { db } from "@/lib/db";
import { fromOutside, isId, problem } from "@/lib/http";
import { marks } from "@/lib/review";

const input = z.object({ issue: z.string().refine(isId), review: z.enum(marks).nullable() });

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  const missing = () => problem("Problem not found.", 404);
  if (!isId(id)) return missing();
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem("Choose a problem and a review.", 400);
  const { issue, review } = parsed.data;
  const result = await db().query(
    `update issues i set review = $1, reviewed_at = case when $1::text is null then null else now() end
     from runs r where i.run_id = r.id and r.owner_id = $2 and r.id = $3 and i.id = $4`,
    [review, owner, id, issue],
  );
  if (!result.rowCount) return missing();
  return new Response(null, { status: 204 });
}
