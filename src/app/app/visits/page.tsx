import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import Link from "next/link";
import { NoVisits, SiteFilter, Title, VisitTable } from "@/components/dash/Results";
import { button, Card, Facts } from "@/components/ui";
import { only, share, sites, trips } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visits" };
const size = 12;
const count = (n: number) => `${n} ${n === 1 ? "website" : "websites"}`;

export default async function Visits({
  searchParams,
}: {
  searchParams: Promise<{ site?: string; page?: string }>;
}) {
  const owner = await requireAccount();
  const [everything, { site, page }] = await Promise.all([trips(owner), searchParams]);
  const all = only(everything, site);
  const last = Math.max(1, Math.ceil(all.length / size));
  const now = Math.min(last, Math.max(1, Math.trunc(Number(page)) || 1));
  const crowds = all.filter((t) => !t.single && t.reached + t.gaveUp > 0);
  const reached = crowds.reduce((n, t) => n + t.reached, 0);
  const finished = crowds.reduce((n, t) => n + t.reached + t.gaveUp, 0);
  const best = crowds.toSorted(
    (a, b) => b.reached / (b.reached + b.gaveUp) - a.reached / (a.reached + a.gaveUp),
  )[0];
  const cost = all.reduce((n, t) => n + t.cost, 0);
  const to = (n: number) =>
    `/app/visits?${new URLSearchParams({ ...(site ? { site } : {}), page: String(n) })}`;
  return (
    <div className="stagger grid gap-5">
      <Title note="Every time you sent visitors to a website.">Visits</Title>
      <SiteFilter sites={sites(everything)} site={site} base="/app/visits" />
      {all.length > 0 && (
        <Facts
          facts={[
            { label: "Visits", value: all.length, note: `to ${count(sites(all).length)}` },
            {
              label: "Got there",
              value: finished ? `${share(reached, finished)}%` : "–",
              note: `${reached} of ${finished} visitors`,
            },
            {
              label: "Best visit",
              value: best ? `${share(best.reached, best.reached + best.gaveUp)}%` : "–",
              note: best?.site,
            },
            {
              label: "AI cost",
              value: `$${cost.toFixed(2)}`,
              note: `$${(cost / all.length).toFixed(2)} a visit`,
            },
          ]}
        />
      )}
      {all.length ? (
        <Card className="overflow-hidden">
          <VisitTable trips={all.slice((now - 1) * size, now * size)} />
        </Card>
      ) : (
        <NoVisits />
      )}
      {last > 1 && (
        <nav
          aria-label="Pages"
          className="flex items-center justify-between gap-4 text-sm text-muted"
        >
          <span>
            Page <span className="font-mono tabular-nums">{now}</span> of{" "}
            <span className="font-mono tabular-nums">{last}</span>
          </span>
          <span className="flex gap-2">
            {now > 1 && (
              <Link href={to(now - 1)} className={button.quiet}>
                Newer
              </Link>
            )}
            {now < last && (
              <Link href={to(now + 1)} className={button.quiet}>
                Older
              </Link>
            )}
          </span>
        </nav>
      )}
    </div>
  );
}
