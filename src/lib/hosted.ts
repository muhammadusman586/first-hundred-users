export const databaseUrl = () =>
  process.env.DATABASE_URL ?? "postgres://localhost:5432/first_hundred_users";

export const remoteDatabase = () =>
  !/^(127\.0\.0\.1|\[::1\]|[a-z0-9_-]*)$/i.test(new URL(databaseUrl()).hostname);

export const hosted = () => Boolean(process.env.VERCEL) || remoteDatabase();

export const ownHosts = () =>
  [
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ].filter((host) => host !== undefined && host !== "");

export function allowed(userId: string) {
  const list = (process.env.ALLOWED_USERS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return list.length ? list.includes(userId) : !hosted();
}
