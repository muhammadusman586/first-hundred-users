import { fork, type ChildProcess } from "node:child_process";
import { claim, wrapUp } from "./crowd";
import { expireShots } from "./expire";

const children = new Set<ChildProcess>();

function dispatch(job: NonNullable<Awaited<ReturnType<typeof claim>>>) {
  return new Promise<void>((resolve) => {
    const child = fork(new URL("./visitor.ts", import.meta.url), { execArgv: ["--import", "tsx"] });
    children.add(child);
    child.on("error", () => console.error("Could not start a visitor"));
    children.add(child);
    child.once("close", (code) => {
      children.delete(child);
      if (open && code !== 0) console.error("Visitor exited early. Its lease will expire.");
      resolve();
    });
    child.send(job);
  });
}

const atOnce = Math.max(1, Number(process.env.CROWD_AT_ONCE ?? 6));
let open = true;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    open = false;
    for (const child of children) if (child.connected) child.disconnect();
    setTimeout(() => process.exit(0), 8000).unref();
  });

const tidy = () => expireShots().catch((error) => console.error(error));
void tidy();
setInterval(tidy, 3_600_000).unref();

const active = new Set<Promise<void>>();
console.log(`The crowd is ready, ${atOnce} at a time`);
while (open) {
  try {
    while (open && active.size < atOnce) {
      const job = await claim();
      if (!job || !open) break;
      const task: Promise<void> = dispatch(job)
        .catch((error) => console.error(error))
        .finally(() => active.delete(task));
      active.add(task);
    }
    if (open) await wrapUp();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
  }
  await Promise.race([new Promise((done) => setTimeout(done, 1000)), ...active]);
}

await Promise.allSettled(active);
process.exit(0);
