import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import Link from "next/link";
import { NoVisits, SiteFilter, Title, VisitTable } from "@/components/dash/Results";
import { button, Card } from "@/components/ui";
import { only, sites, trips } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visits" };
const size = 12;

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
  const to = (n: number) =>
    `/app/visits?${new URLSearchParams({ ...(site ? { site } : {}), page: String(n) })}`;
  return (
    <div className="stagger grid gap-5">
      <Title note="Every time you sent visitors to a website.">Visits</Title>
      <SiteFilter sites={sites(everything)} site={site} base="/app/visits" />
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
