import { withOwnerLock } from "./visitLimits";

export const isOwner = (id: unknown): id is string =>
  typeof id === "string" && /^user_[a-zA-Z0-9]+$/.test(id);

export async function closeAccount(owner: string) {
  if (!isOwner(owner)) throw new Error("That is not a Clerk user ID");
  return withOwnerLock(owner, async (client) => {
    const { rows } = await client.query<{ id: string }>(
      "delete from runs where owner_id = $1 returning id",
      [owner],
    );
    for (const table of [
      "api_keys",
      "visit_limits",
      "deleted_visit_usage",
      "release_checks",
      "preferences",
    ])
      await client.query(`delete from ${table} where owner_id = $1`, [owner]);
    await client.query(
      `insert into closed_accounts (owner_id, runs) values ($1, $2)
        on conflict (owner_id) do update set runs = closed_accounts.runs || excluded.runs`,
      [owner, rows.map(({ id }) => id)],
    );
    return rows.length;
  });
}
