import { requireAccount } from "@/lib/account";
import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NoVisits, Panel, ProblemRows, SiteFilter, Title } from "@/components/dash/Results";
import { Card, Facts } from "@/components/ui";
import { latest, only, problems, sites, trips, type Problem } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Problems" };

const views = [
  { id: "all", label: "All", has: () => true },
  { id: "left", label: "Someone left", has: (p: Problem) => p.stopped > 0 },
  { id: "slowed", label: "Only slowed", has: (p: Problem) => !p.stopped },
];

export default async function Problems({
  searchParams,
}: {
  searchParams: Promise<{ site?: string; show?: string }>;
}) {
  const owner = await requireAccount();
  const [everything, { site, show }] = await Promise.all([trips(owner), searchParams]);
  const all = only(everything, site);
  const [found, hidden] = await Promise.all([problems(owner, all), problems(owner, all, true)]);
  const visits = latest(all);
  const view = views.find((v) => v.id === show) ?? views[0];
  const shown = found.filter(view.has);
  const troubled = visits.filter((t) => found.some((p) => p.run_id === t.id));
  const clear = visits.filter((t) => !troubled.includes(t));
  const count = (n: number) => `${n} ${n === 1 ? "problem" : "problems"}`;
  const to = (id: string) => {
    const query = new URLSearchParams({
      ...(site ? { site } : {}),
      ...(id === "all" ? {} : { show: id }),
    }).toString();
    return `/app/problems${query ? `?${query}` : ""}`;
  };

  return (
    <div className="stagger grid gap-5">
      <Title note="What stopped or slowed people in the latest finished visit to each website.">
        Problems
      </Title>
      <SiteFilter
        sites={sites(everything)}
        site={site}
        base="/app/problems"
        keep={view.id === "all" ? {} : { show: view.id }}
      />
      {!all.length && <NoVisits />}
      {found.length > 0 && (
        <Facts
          facts={[
            { label: "To fix", value: found.length, note: "not dismissed" },
            {
              label: "Made someone leave",
              value: found.filter((p) => p.stopped > 0).length,
              note: "fix these first",
            },
            {
              label: "Confirmed by you",
              value: found.filter((p) => p.review === "confirmed").length,
              note: `${found.filter((p) => !p.review).length} not checked yet`,
            },
            {
              label: "Websites with problems",
              value: `${troubled.length}/${visits.length}`,
              note: "in their latest visit",
            },
          ]}
        />
      )}
      {found.some((p) => p.stopped) && found.some((p) => !p.stopped) && (
        <nav
          aria-label="Choose which problems to show"
          className="flex max-w-full gap-0.5 justify-self-start overflow-x-auto rounded-lg border border-line bg-tint p-0.5"
        >
          {views.map((v) => (
            <Link
              key={v.id}
              href={to(v.id)}
              scroll={false}
              aria-current={v === view}
              className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm text-muted transition-colors hover:text-ink focus-visible:-outline-offset-2 aria-[current=true]:bg-tint-strong aria-[current=true]:font-medium aria-[current=true]:text-ink max-sm:min-h-10"
            >
              {v.label}
              <span className="font-mono text-xs tabular-nums">{found.filter(v.has).length}</span>
            </Link>
          ))}
        </nav>
      )}
      {troubled.map((t) => {
        const own = shown.filter((p) => p.run_id === t.id);
        if (!own.length) return null;
        return (
          <Panel
            key={t.id}
            flush
            title={t.site}
            note={`${count(own.length)}. ${t.reached} of ${t.crowd} visitors got there.`}
            href={`/run/${t.id}`}
            link="Open visit"
          >
            <ProblemRows problems={own} />
          </Panel>
        );
      })}
      {found.length > 0 && !shown.length && (
        <Card className="px-5 py-8 text-sm text-muted">No problems of this kind.</Card>
      )}
      {clear.length > 0 && view.id === "all" && (
        <Panel
          flush
          title="Nothing to fix"
          note={
            !found.length && hidden.length
              ? "All reported problems have been dismissed."
              : "No open problems in the latest finished visit"
          }
        >
          <ul className="divide-y divide-line">
            {clear.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/run/${t.id}`}
                  className="flex min-h-11 items-center gap-3.5 px-5 py-3 text-sm transition-colors hover:bg-tint"
                >
                  <CircleCheck size={16} strokeWidth={1.75} className="shrink-0 text-tone-green" />
                  <span className="min-w-0 flex-1 truncate font-medium">{t.site}</span>
                  <span className="shrink-0 text-muted">
                    {t.dismissed > 0 && <span className="max-sm:hidden">All dismissed · </span>}
                    <span className="font-mono tabular-nums">
                      {t.reached}/{t.crowd}
                    </span>{" "}
                    got there
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {hidden.length > 0 && (
        <details className="rounded-xl border border-line bg-card">
          <summary className="min-h-11 px-5 py-3 text-sm font-medium text-muted">
            Dismissed ({hidden.length})
          </summary>
          <ProblemRows problems={hidden} site={!site} />
        </details>
      )}
    </div>
  );
}
