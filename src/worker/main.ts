import "./sandbox";
import { remoteDatabase } from "../lib/hosted";
import { finishClosing } from "./closed";
import { claim, wrapUp } from "./crowd";
import { expireShots, expireSiteVisits } from "./expire";
import { closeRooms, host } from "./host";
import { checkIn, doorbell, quietMs, unfinished } from "./idle";

if (process.env.PRACTICE_HOSTS && remoteDatabase()) {
  console.error("PRACTICE_HOSTS opens private addresses. Remove it to use a hosted database.");
  process.exit(1);
}

const atOnce = Math.max(1, Number(process.env.CROWD_AT_ONCE ?? 6));
let open = true;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    open = false;
    closeRooms();
    setTimeout(() => process.exit(0), 8000).unref();
  });

const active = new Set<Promise<void>>();
let reading: Promise<void> | undefined;
const rang = doorbell();
let busy = true;
let tidied = 0;

const hello = () => void checkIn().catch(() => console.error("Could not reach the database."));
setInterval(() => {
  if (busy) hello();
}, 10_000).unref();
hello();

console.log(`The crowd is ready, ${atOnce} at a time`);
while (open) {
  if (!busy && (await rang())) {
    busy = true;
    hello();
  }
  if (busy && open) {
    if (Date.now() - tidied > 3_500_000) {
      tidied = Date.now();
      await expireShots().catch((error) => console.error(error));
      await expireSiteVisits().catch((error) => console.error(error));
      await finishClosing().catch((error) => console.error(error));
    }
    try {
      while (open && active.size < atOnce) {
        const job = await claim();
        if (!job || !open) break;
        const task: Promise<void> = host(job)
          .catch(() => console.error("A visitor could not finish."))
          .finally(() => active.delete(task));
        active.add(task);
      }
      if (open)
        reading ??= wrapUp()
          .catch(() => console.error("Could not sum up a visit."))
          .finally(() => (reading = undefined));
      busy = !process.env.WAKE_URL || active.size > 0 || (await unfinished());
    } catch (error) {
      console.error("Could not process the queue.");
    }
  }
  await Promise.race([new Promise((done) => setTimeout(done, busy ? 1000 : quietMs)), ...active]);
}

await Promise.allSettled([...active, reading]);
process.exit(0);
