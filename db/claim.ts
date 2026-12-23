import { db } from "../src/lib/db";

const [owner, ...extra] = process.argv.slice(2);
if (!/^user_[a-zA-Z0-9]+$/.test(owner ?? "") || extra.length) {
  throw new Error("Run pnpm claim with one Clerk user ID (user_...).");
}

try {
  const result = await db().query("update runs set owner_id = $1 where owner_id is null", [owner]);
  console.log("Visits claimed:", result.rowCount);
} finally {
  await db().end();
}
