import { issueTotals, reviewOrder } from "./issueQueries";
import type { Review } from "./review";
import { cache } from "react";
import { rows } from "./db";
import type { Persona, Run, VisitStatus } from "./types";

export type Guest = {
  id: string;
  persona: Persona;
  status: VisitStatus;
  page: string | null;
  ending: string | null;
};

export type Trip = Pick<Run, "id" | "url" | "goal" | "crowd" | "status" | "created_at"> & {
  site: string;
  cost: number;
  single: boolean;
  guests: Guest[];
  reached: number;
  gaveUp: number;
  issues: number;
  dismissed: number;
  top: string | null;
};

export type Problem = {
  id: string;
  run_id: string;
  site: string;
  rank: number;
  review: Review | null;
  title: string;
  fix: string;
  page: string;
  visitors: number;
  stopped: number;
  crowd: number;
};

export const siteOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

export const share = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0;

export const trips = cache(async (owner: string): Promise<Trip[]> => {
  const found = await rows<Omit<Trip, "site" | "reached" | "gaveUp">>(
    `select r.id, r.url, r.goal, r.crowd, r.status, r.created_at, r.cost::float8 as cost, r.source_visit is not null as single,
    coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'persona', v.persona, 'status', v.status, 'page', v.last_page, 'ending', v.ending) order by v.seat) from visits v where v.run_id = r.id), '[]'::jsonb) as guests,
    ${issueTotals},
    (select count(*)::int from issues where run_id = r.id and review = 'dismissed') as dismissed
    from runs r where r.owner_id=$1 order by r.created_at desc limit 200`,
    [owner],
  );
  return found.map((r) => ({
    ...r,
    site: siteOf(r.url),
    reached: r.guests.filter((g) => g.status === "reached").length,
    gaveUp: r.guests.filter((g) => g.status === "left").length,
  }));
});

export const sites = (all: Trip[]) => [...new Set(all.map((t) => t.site))];
export const only = (all: Trip[], site?: string) =>
  site ? all.filter((t) => t.site === site) : all;

export function latest(all: Trip[]) {
  const seen = new Map<string, Trip>();
  for (const trip of all)
    if (trip.status === "done" && !trip.single && !seen.has(trip.site)) seen.set(trip.site, trip);
  return [...seen.values()];
}

export async function problems(owner: string, all: Trip[], dismissed = false): Promise<Problem[]> {
  const from = new Map(latest(all).map((t) => [t.id, t]));
  if (!from.size) return [];
  const found = await rows<Omit<Problem, "site" | "crowd">>(
    `select id, run_id, rank, review, title, fix, page, visitors, stopped from issues
      where run_id in (select id from runs where owner_id = $2) and run_id = any($1::uuid[])
      and (review is not distinct from 'dismissed') = $3
      order by ${reviewOrder}, stopped desc, visitors desc, rank`,
    [[...from.keys()], owner, dismissed],
  );
  return found.map((p) => ({
    ...p,
    site: from.get(p.run_id)!.site,
    crowd: from.get(p.run_id)!.crowd,
  }));
}

export const guestsOf = (all: Trip[]) =>
  all
    .filter((t) => !t.single)
    .flatMap((t) => t.guests.map((g) => ({ ...g, run: t.id, site: t.site })))
    .filter((g) => g.status === "reached" || g.status === "left");
