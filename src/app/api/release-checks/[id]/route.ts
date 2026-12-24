import { account, unauthorized } from "@/lib/account";
import { fromOutside, isId, problem } from "@/lib/http";
import { saveCheck, removeCheck } from "@/lib/releaseChecks";

type Context = { params: Promise<{ id: string }> };

function action(change: (owner: string, id: string) => Promise<Response>) {
  return async (request: Request, { params }: Context) => {
    const owner = await account();
    if (!owner) return unauthorized();
    if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
    const { id } = await params;
    if (!isId(id)) return problem("Not found", 404);
    return change(owner, id);
  };
}

export const POST = action(saveCheck);
export const DELETE = action(removeCheck);
