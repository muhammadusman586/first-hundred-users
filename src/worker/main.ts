import { fork } from "node:child_process";
import { claim, wrapUp } from "./crowd";

function dispatch(job: NonNullable<Awaited<ReturnType<typeof claim>>>) {
  return new Promise<void>((resolve) => {
    const child = fork(new URL("./visitor.ts", import.meta.url), { execArgv: ["--import", "tsx"] });
    child.on("error", () => console.error("Could not start a visitor"));
    child.once("close", (code) => {
      if (code !== 0) console.error("Visitor exited early. Its lease will expire.");
      resolve();
    });
    child.send(job);
  });
}

const atOnce = Math.max(1, Number(process.env.CROWD_AT_ONCE ?? 6));
let open = true;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { open = false; setTimeout(() => process.exit(0), 3000).unref(); });

const active = new Set<Promise<void>>();
console.log(`The crowd is ready, ${atOnce} at a time`);
while (open) {
  try {
    while (open && active.size < atOnce) {
      const job = await claim();
      if (!job) break;
      const task: Promise<void> = dispatch(job).catch((error) => console.error(error)).finally(() => active.delete(task));
      active.add(task);
    }
    await wrapUp();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
  }
  await Promise.race([new Promise((done) => setTimeout(done, 1000)), ...active]);
}
await Promise.allSettled(active);
process.exit(0);
