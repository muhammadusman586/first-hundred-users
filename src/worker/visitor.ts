import { launch } from "../lib/browser";
import { db } from "../lib/db";
import { walk } from "./crowd";

process.once("message", async (job: Parameters<typeof walk>[1]) => {
  const browser = await launch();
  try {
    await walk(browser, job);
  } finally {
    await browser.close();
    await db().end();
    process.disconnect?.();
  }
});
