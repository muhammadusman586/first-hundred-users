import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { byLimit, NoVisits, Panel, SiteFilter, Title } from "@/components/dash/Results";
import { Card, IconTile, Meter } from "@/components/ui";
import { limitsOf, pageName } from "@/components/words";
import { guestsOf, only, share, sites, trips } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visitors" };

export default async function Visitors({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>;
}) {
  const owner = await requireAccount();
  const [everything, { site }] = await Promise.all([trips(owner), searchParams]);
  const all = only(everything, site);
  const left = guestsOf(all)
    .filter((g) => g.status === "left" && g.ending)
    .slice(0, 9);
  return (
    <div className="stagger grid gap-5">
      <Title note="How each kind of person got on, hardest hit first.">Visitors</Title>
      <SiteFilter sites={sites(everything)} site={site} base="/app/visitors" />
      {!all.length && <NoVisits />}
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        {byLimit(all).map(({ limit, guests, reached }) => (
          <li key={limit.id}>
            <Card className="group h-full p-5 transition-colors duration-200 hover:border-rail">
              <div className="flex items-center gap-2.5">
                <IconTile icon={limit.icon} />
                <h2 className="text-sm font-medium">{limit.label}</h2>
              </div>
              <p className="mt-4 font-mono text-3xl font-medium tracking-tight tabular-nums">
                {share(reached, guests.length)}%
              </p>
              <p className="mt-1 text-sm text-muted">
                {reached} of {guests.length} got there
              </p>
              <Meter
                className="mt-4 h-1.5"
                parts={[{ value: reached, mood: "good" }]}
                max={guests.length}
              />
              <div aria-hidden className="mt-4 flex -space-x-2">
                {guests.slice(0, 7).map((g) => (
                  <span key={g.id} className="rounded-full ring-2 ring-card">
                    <Avatar persona={g.persona} status={g.status} mark={false} size={28} />
                  </span>
                ))}
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {left.length > 0 && (
        <Panel
          flush
          title="Why they left"
          note="What stopped them. Choose one to replay the visit."
        >
          <ul className="grid overflow-hidden rounded-b-xl md:grid-cols-2 xl:grid-cols-3">
            {left.map((g) => (
              <li key={g.id} className="-mb-px border-b border-line md:-mr-px md:border-r">
                <Link
                  href={`/run/${g.run}/visitor/${g.id}`}
                  className="group flex h-full flex-col gap-4 p-5 transition-colors hover:bg-tint"
                >
                  <span className="line-clamp-4 grow text-ink-2">{g.ending}</span>
                  <span className="flex items-center gap-3 text-sm">
                    <Avatar persona={g.persona} status={g.status} size={34} />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {g.persona.name}, {g.persona.age}
                      </span>
                      <span className="block truncate text-muted">
                        {limitsOf(g.persona)[0]?.label} · {pageName(g.page ?? "/")}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
