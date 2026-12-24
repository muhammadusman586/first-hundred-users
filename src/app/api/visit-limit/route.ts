import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { maxDailyCents } from "@/lib/policy";
import { withOwnerLock } from "@/lib/visitLimits";
import { z } from "zod";

export async function PUT(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const input = z
    .object({ cents: z.number().int().min(0).max(maxDailyCents) })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(`Choose a limit from $0 to $${maxDailyCents / 100}.`, 400);
  await withOwnerLock(owner, (client) =>
    client.query(
      "insert into visit_limits (owner_id,daily_cents) values ($1,$2) on conflict(owner_id) do update set daily_cents=excluded.daily_cents",
      [owner, input.data.cents],
    ),
  );
  return new Response(null, { status: 204 });
}
