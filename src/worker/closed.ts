import { closeAccount } from "../lib/closed";
import { db, rows } from "../lib/db";
import { dropShots } from "../lib/shots";

export async function finishClosing() {
  const closed = await rows<{ owner_id: string; runs: string[]; settled: boolean }>(
    "select owner_id, runs, closed_at < now() - interval '1 day' as settled from closed_accounts",
  );
  for (const { owner_id, runs, settled } of closed) {
    try {
      await closeAccount(owner_id);
      for (const id of runs) await dropShots(id);
      if (settled)
        await db().query("delete from closed_accounts where owner_id = $1 and runs = $2", [
          owner_id,
          runs,
        ]);
    } catch (error) {
      console.error(
        `Could not finish closing an account: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
