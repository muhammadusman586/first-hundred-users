import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import { NoVisits, Panel, ProblemRows, SiteFilter, Title } from "@/components/dash/Results";
import { latest, only, problems, sites, trips } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Problems" };

export default async function Problems({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>;
}) {
  const owner = await requireAccount();
  const [everything, { site }] = await Promise.all([trips(owner), searchParams]);
  const all = only(everything, site);
  const found = await problems(owner, all);
  const count = (n: number) => `${n} ${n === 1 ? "problem" : "problems"}`;
  return (
    <div className="stagger grid gap-5">
      <Title note="What stopped or slowed people in the latest finished visit to each website.">
        Problems
      </Title>
      <SiteFilter sites={sites(everything)} site={site} base="/app/problems" />
      {!all.length && <NoVisits />}
      {latest(all).map((t) => {
        const own = found.filter((p) => p.run_id === t.id);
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
    </div>
  );
}
