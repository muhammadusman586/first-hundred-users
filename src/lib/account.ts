import { auth } from "@clerk/nextjs/server";
import { problem } from "./http";

export function localTestAccount() {
  if (process.env.NODE_ENV !== "development" || process.env.FHU_TEST_LOGIN !== "1") return null;
  const url = process.env.TEST_DATABASE_URL;
  if (!url || url !== process.env.DATABASE_URL) return null;
  const { hostname, pathname } = new URL(url);
  return ["localhost", "127.0.0.1"].includes(hostname) && pathname.endsWith("_test")
    ? "user_local_test"
    : null;
}

export async function account(read: () => Promise<{ userId: string | null }> = auth) {
  return localTestAccount() ?? (await read()).userId;
}

export async function requireAccount() {
  const user = localTestAccount();
  if (user) return user;
  const session = await auth();
  return session.userId ?? session.redirectToSignIn();
}

export const unauthorized = () => problem("Please sign in.", 401);
