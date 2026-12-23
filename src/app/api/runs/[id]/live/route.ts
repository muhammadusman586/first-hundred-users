import { getRun } from "@/lib/runs";
import { account, unauthorized } from "@/lib/account";
import { fromOutside, isId, problem } from "@/lib/http";
import { listen } from "@/lib/listen";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const { id } = await params;
  if (!isId(id) || !(await getRun(owner, id))) return problem("Not found", 404);
  const text = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    async start(out) {
      const send = (line: string) => {
        try {
          out.enqueue(text.encode(line));
        } catch {
          stop();
        }
      };
      const finish = () => {
        stop();
        try {
          out.close();
        } catch {}
      };
      const limit = setTimeout(finish, 280_000);
      const quiet = setInterval(() => send("data: changed\n\n"), 20_000);
      const unlisten = await listen((run) => {
        if (!run || run === id) send("data: changed\n\n");
      });
      stop = () => {
        clearInterval(quiet);
        clearTimeout(limit);
        unlisten();
      };
      if (request.signal.aborted) return stop();
      request.signal.addEventListener("abort", finish);
      send("retry: 1000\ndata: ready\n\n");
    },
    cancel: () => stop(),
  });
  return new Response(body, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform" },
  });
}
