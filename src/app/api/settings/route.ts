import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { changes, updatePreferences } from "@/lib/settings";

export async function PUT(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return problem("Send JSON.", 415);
  const input = changes.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return problem(
      "Choose 5, 10, 25, 50 or 100 visitors or keep screenshots for 1, 7 or 14 days.",
      400,
    );
  const saved = await updatePreferences(owner, input.data);
  return saved
    ? Response.json(saved, { headers: { "Cache-Control": "no-store" } })
    : problem("This account has been closed.", 403);
}
