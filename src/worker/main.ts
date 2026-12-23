import type { Browser } from "playwright";
import { launch } from "../lib/browser";
import { claim, walk, wrapUp } from "./crowd";

const atOnce = Math.max(1, Number(process.env.CROWD_AT_ONCE ?? 6));
let open = true;
let browser: Browser | undefined;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { open = false; setTimeout(() => process.exit(0), 3000).unref(); });

const active = new Set<Promise<void>>();
console.log(`The crowd is ready, ${atOnce} at a time`);
while (open) {
  try {
    while (open && active.size < atOnce) {
      const job = await claim();
      if (!job) break;
      if (!browser?.isConnected()) browser = await launch();
      const task: Promise<void> = walk(browser, job).catch((error) => console.error(error)).finally(() => active.delete(task));
      active.add(task);
    }
    await wrapUp();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
  }
  await Promise.race([new Promise((done) => setTimeout(done, 1000)), ...active]);
}
await browser?.close();
process.exit(0);
