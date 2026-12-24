import { db } from "@/lib/db";
import { makeCrowd } from "@/lib/personas";

const owner = "user_local_test";
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const pages = [
  "/",
  "/shop",
  "/shop/mangoes",
  "/basket",
  "/checkout",
  "/checkout/address",
  "/checkout/pay",
  "/help",
  "/help/delivery",
  "/help/returns",
  "/about",
  "/contact",
];

type Place = { status: "visiting" | "left" | "reached"; page: number };

const place = (status: Place["status"], page: number, times = 1): Place[] =>
  Array.from({ length: times }, () => ({ status, page }));

const crowds: Record<number, Place[]> = {
  5: [
    ...place("visiting", 0),
    ...place("visiting", 1),
    ...place("left", 2),
    ...place("reached", 3, 2),
  ],
  25: [
    ...place("visiting", 0, 9),
    ...place("visiting", 4),
    ...place("visiting", 10),
    ...place("left", 6),
    ...place("left", 8),
    ...place("left", 9),
    ...place("left", 11),
    ...place("reached", 3, 10),
  ],
};

export async function seedStill(crowd: 5 | 25) {
  const places = crowds[crowd];
  const people = makeCrowd(crowd);
  const [run] = (
    await db().query(
      `insert into runs (url, goal, crowd, may_submit, owner_id, status)
      values ('http://127.0.0.1:1/', 'Order one box of mangoes to be delivered to your home.', $1, true, $2, 'visiting')
      returning id`,
      [crowd, owner],
    )
  ).rows;
  for (const [seat, { status, page }] of places.entries()) {
    const [visit] = (
      await db().query(
        `insert into visits (run_id, seat, persona, status, attempts, lease_until, last_page, started_at, finished_at, ending)
        values ($1, $2, $3, $4, 1, now() + interval '1 day', $5, now(), $6, $7)
        returning id`,
        [
          run.id,
          seat,
          people[seat],
          status,
          pages[page],
          status === "visiting" ? null : new Date(),
          status === "left" ? "I could not find where to go next." : null,
        ],
      )
    ).rows;
    for (let n = 1; n <= page + 1; n++) {
      await db().query(
        `insert into steps (visit_id, n, page, title, thought, patience, action, result)
        values ($1, $2, $3, $4, $5, 8, 'click', 'ok')`,
        [
          visit.id,
          n,
          pages[n - 1],
          `Page ${n}`,
          `Looking at page ${n} for the way to the mangoes.`,
        ],
      );
      if (n === page + 1)
        await db().query("insert into shots (visit_id, n, image) values ($1, $2, $3)", [
          visit.id,
          n,
          pixel,
        ]);
    }
  }
  return run.id as string;
}

export async function holdWorker() {
  await db().query(
    `insert into worker_seen (id, at) values (true, now() + interval '1 hour')
    on conflict (id) do update set at = excluded.at`,
  );
}

export async function releaseWorker() {
  await db().query("update worker_seen set at = now() - interval '1 hour'");
}

export async function clearStill(ids: string[]) {
  if (ids.length) await db().query("delete from runs where id = any($1)", [ids]);
}
