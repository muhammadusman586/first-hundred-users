import { db, rows } from "../lib/db";

export const quietMs = 10_000;
const longest = 3_600_000;

export function doorbell(url = process.env.WAKE_URL) {
  let mark: string | undefined;
  let checked = Date.now();
  return async () => {
    if (!url) return true;
    const now = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "error" })
      .then((response) => (response.ok ? response.text() : undefined))
      .catch(() => undefined);
    const rang = now !== undefined && now !== mark;
    mark = now ?? mark;
    if (!rang && Date.now() - checked < longest) return false;
    checked = Date.now();
    return true;
  };
}

export const checkIn = () =>
  db().query(
    "insert into worker_seen (id) values (true) on conflict (id) do update set at = now()",
  );

export async function unfinished() {
  const [found] = await rows<{ any: boolean }>(
    "select exists (select 1 from runs where owner_id is not null and status in ('visiting', 'reading')) as any",
  );
  return found.any;
}
