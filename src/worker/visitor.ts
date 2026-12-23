import { launch } from "../lib/browser";
import { rows } from "../lib/db";
import { walk } from "./crowd";

let opening: ReturnType<typeof launch> | undefined;
let closing = false;

async function close() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(1), 6000).unref();
  await opening?.then((browser) => browser.close()).catch(() => {});
  process.exit(0);
}

for (const signal of ["disconnect", "SIGINT", "SIGTERM"] as const) process.once(signal, close);

process.once("message", async (job: Parameters<typeof walk>[1]) => {
  opening = launch();
  const browser = await opening;
  if (closing) return;
  const guard = setInterval(async () => {
    const active = await rows(
      "select 1 from visits where id = $1 and attempts = $2 and status = 'visiting' and lease_until > now()",
      [job.id, job.attempts],
    ).catch(() => undefined);
    if (active && !active.length) void close();
  }, 1000);
  try {
    await walk(browser, job);
  } finally {
    clearInterval(guard);
    await close();
  }
});
