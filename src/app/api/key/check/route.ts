import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { checkKey } from "@/lib/keys";
import { keyProblem } from "@/lib/keyProblem";

export async function POST(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  try {
    const status = await checkKey(owner);
    return status
      ? Response.json(status, { headers: { "Cache-Control": "no-store" } })
      : problem("Wait a minute before checking your key again.", 429);
  } catch (error) {
    return keyProblem(error);
  }
}
