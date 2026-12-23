import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { removeKey, saveKey } from "@/lib/keys";
import { KeyError } from "@/lib/provider";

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
    if (error instanceof KeyError)
      return problem(
        error.reason === "invalid"
          ? "OpenAI rejected this key. Check the key or try another one."
          : error.message,
        error.reason === "limited"
          ? 429
          : error.reason === "unavailable" || error.reason === "vault"
            ? 503
            : 400,
      );
    return problem("Could not update your key. Try again.", 500);
  }
}
export { change as PUT, change as DELETE };
