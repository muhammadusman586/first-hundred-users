import { rows } from "../lib/db";
import { walk, type Job } from "./crowd";
import { openRoom } from "./room";

const rooms = new Set<ReturnType<typeof openRoom>>();
export const closeRooms = () => rooms.forEach((room) => void room.close());

export async function host(job: Job, patience?: number) {
  const room = openRoom(patience);
  rooms.add(room);
  const ended = new AbortController();
  const guard = setInterval(async () => {
    const active = await rows(
      "select 1 from visits where id = $1 and attempts = $2 and status = 'visiting' and lease_until > now()",
      [job.id, job.attempts],
    ).catch(() => undefined);
    if (!active || active.length) return;
    ended.abort();
    void room.close();
  }, 1000);
  try {
    await walk(room.enter, job, ended.signal);
  } finally {
    clearInterval(guard);
    await room.close();
    rooms.delete(room);
  }
}
