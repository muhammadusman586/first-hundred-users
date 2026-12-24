import { crowdLimit } from "@/lib/visitLimits";
import { firstCrowd } from "@/lib/policy";
import { ReleaseChecks } from "@/components/ReleaseChecks";
import { releaseChecks } from "@/lib/releaseChecks";
import { requireAccount } from "@/lib/account";
import { CircleCheck, DoorOpen, Footprints, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import {
  NoVisits,
  Panel,
  ProblemRows,
  SiteFilter,
  Struggles,
  Title,
  VisitChart,
  VisitTable,
} from "@/components/dash/Results";
import { SetupGuide } from "@/components/dash/SetupGuide";
import { keyStatus } from "@/lib/keys";
import { Stat } from "@/components/ui";
import { latest, only, problems, share, siteOf, sites, trips, type Trip } from "@/lib/overview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overview" };

export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>;
}) {
  const owner = await requireAccount();
  const [everything, saved, { site }] = await Promise.all([
    trips(owner),
    releaseChecks(owner),
    searchParams,
  ]);
  const checks = site ? saved.filter((c) => siteOf(c.url) === site) : saved;
  const most = checks.some((c) => c.crowd > firstCrowd) ? await crowdLimit(owner) : undefined;
  const panel = <ReleaseChecks checks={checks} most={most} />;
  const filter = (
    <SiteFilter
      sites={[...new Set([...sites(everything), ...saved.map((c) => siteOf(c.url))])]}
      site={site}
      base="/app"
    />
  );
  const all = only(everything, site);
  const title = (
    <Title note="How AI visitors got on with your websites, and what to fix first.">Overview</Title>
  );
  const active = (trip: Trip) => trip.status === "visiting" || trip.status === "reading";
  const firstVisit =
    !site &&
    !saved.length &&
    !everything.some(
      (trip) =>
        trip.status === "done" || (!active(trip) && trip.guests.some((guest) => guest.page)),
    );
  const guide = firstVisit ? (
    <SetupGuide hasKey={Boolean(await keyStatus(owner))} runId={everything.find(active)?.id} />
  ) : null;
  if (!all.length)
    return (
      <div className="grid gap-6">
        {title}
        {filter}
        {!checks.length && (guide ?? <NoVisits />)}
        {panel}
      </div>
    );
  const found = await problems(owner, all);
  const crowds = all.filter((t) => !t.single);
  const reached = crowds.reduce((n, t) => n + t.reached, 0);
  const gaveUp = crowds.reduce((n, t) => n + t.gaveUp, 0);
  const cost = all.reduce((n, t) => n + t.cost, 0);
  const query = site ? `?site=${encodeURIComponent(site)}` : "";
  const blockers = found.filter((p) => p.stopped > 0).length;
  return (
    <div className="stagger grid gap-5">
      {title}
      {guide}
      {filter}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        <Stat
          icon={Footprints}
          tone="orange"
          label="Visits"
          href={`/app/visits${query}`}
          value={all.length}
          note={`$${cost.toFixed(2)} of AI use`}
        />
        <Stat
          icon={CircleCheck}
          tone="green"
          label="Got there"
          href={`/app/visitors${query}`}
          value={`${share(reached, reached + gaveUp)}%`}
          note={`${reached} of ${reached + gaveUp} visitors`}
        />
        <Stat
          icon={DoorOpen}
          tone="rose"
          label="Gave up"
          href={`/app/visitors${query}`}
          value={gaveUp}
          note="left before the goal"
        />
        <Stat
          icon={TriangleAlert}
          tone="amber"
          label="Problems to fix"
          href={`/app/problems${query}`}
          value={found.length}
          note={`${blockers} made someone leave`}
        />
      </div>
      {panel}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <Panel
          title="Who got there, visit by visit"
          note="Oldest on the left. Choose a bar to open that visit."
        >
          <VisitChart trips={all} />
          <ul className="mt-5 flex gap-5 text-sm text-muted">
            <li className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-good" />
              Got there
            </li>
            <li className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-bad opacity-25" />
              Gave up
            </li>
          </ul>
        </Panel>
        <Panel
          title="Who struggles most"
          note="Share who reached the goal"
          href={`/app/visitors${query}`}
          link="Visitors"
        >
          <Struggles trips={all} />
        </Panel>
      </div>
      <Panel
        flush
        title="Fix these first"
        note="From the latest finished visit to each website"
        href={`/app/problems${query}`}
        link="All problems"
      >
        <ProblemRows
          problems={found.slice(0, 5)}
          site={!site}
          allDismissed={latest(all).some((t) => t.dismissed > 0)}
        />
      </Panel>
      <Panel flush title="Recent visits" href={`/app/visits${query}`} link="All visits">
        <VisitTable trips={all.slice(0, 6)} />
      </Panel>
    </div>
  );
}
