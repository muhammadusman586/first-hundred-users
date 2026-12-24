import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { seal } from "@/lib/vault";

export async function seedKey(owner = "user_test") {
  process.env.KEY_SECRET ??= randomBytes(32).toString("hex");
  await db().query(
    `insert into api_keys (owner_id, encrypted_value, last4) values ($1, $2, 'test')
    on conflict (owner_id) do update set encrypted_value = excluded.encrypted_value, last4 = excluded.last4`,
    [owner, seal(owner, "synthetic-test")],
  );
}

export async function resetVisits() {
  await db().query("delete from runs");
  await db().query("delete from deleted_visit_usage where owner_id = 'user_test'");
  await db().query("delete from visit_limits where owner_id = 'user_test'");
}
