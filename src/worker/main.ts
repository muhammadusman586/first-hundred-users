import "./sandbox";
import { claim, wrapUp } from "./crowd";
import { expireShots } from "./expire";
import { closeRooms, host } from "./host";

const atOnce = Math.max(1, Number(process.env.CROWD_AT_ONCE ?? 6));
let open = true;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    open = false;
    closeRooms();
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
      const task: Promise<void> = host(job)
        .catch(() => console.error("A visitor could not finish."))
        .finally(() => active.delete(task));
      active.add(task);
    }
    if (open) await wrapUp();
  } catch (error) {
    console.error("Could not process the queue.");
  }
  await Promise.race([new Promise((done) => setTimeout(done, 1000)), ...active]);
}

await Promise.allSettled(active);
process.exit(0);
