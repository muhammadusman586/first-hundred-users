import { createClerkClient } from "@clerk/nextjs/server";
import { closeAccount, isOwner } from "../src/lib/closed";
import { db, rows } from "../src/lib/db";

const [owner, ...extra] = process.argv.slice(2);
if ((owner && !isOwner(owner)) || extra.length)
  throw new Error("Run pnpm accounts, or pnpm accounts with one Clerk user ID (user_...).");
if (!process.env.CLERK_SECRET_KEY) throw new Error("Set CLERK_SECRET_KEY first.");

const clerk = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
  apiUrl: process.env.CLERK_API_URL,
});
const exists = (id: string) =>
  clerk.users.getUser(id).then(
    () => true,
    (error) => {
      if (error?.status === 404) return false;
      throw new Error(
        `Clerk could not be asked (${error?.status ?? "no answer"}). Nothing changed.`,
      );
    },
  );

try {
  if (owner) {
    if (await exists(owner))
      throw new Error("This account is still open in Clerk. Nothing changed.");
    console.log("Account data deleted. Visits:", await closeAccount(owner));
  } else {
    const owners = await rows<{ owner_id: string }>(
      `select owner_id from runs where owner_id is not null union select owner_id from api_keys
        union select owner_id from visit_limits union select owner_id from deleted_visit_usage`,
    );
    const gone: string[] = [];
    for (const { owner_id } of owners) if (!(await exists(owner_id))) gone.push(owner_id);
    console.log(`Clerk knows ${owners.length - gone.length} of ${owners.length} people.`);
    if (gone.length) console.log("Not in Clerk:\n" + gone.join("\n"));
    if (gone.length && gone.length === owners.length)
      console.log("It knows nobody, so check that CLERK_SECRET_KEY belongs to this app.");
  }
} finally {
  await db().end();
}
