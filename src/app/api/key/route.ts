import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { removeKey, saveKey } from "@/lib/keys";
import { keyProblem } from "@/lib/keyProblem";

async function change(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  try {
    if (request.method === "DELETE") {
      await removeKey(owner);
      return new Response(null, { status: 204 });
    }
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
      return problem("Send JSON.", 415);
    const input = await request.json().catch(() => null);
    if (typeof input?.key !== "string") return problem("Enter your OpenAI key.", 400);
    return Response.json(await saveKey(owner, input.key), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return keyProblem(error);
  }
}
export { change as PUT, change as DELETE };
