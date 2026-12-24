"use client";
import { ChevronDown, CirclePlay, TriangleAlert, Wrench } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Evidence, Issue, Run } from "@/lib/types";
import type { Seat } from "@/lib/views";
import { labels } from "@/lib/review";
import { Dismissed, ProblemReview, type Reviews } from "./ProblemReview";
import { Avatar } from "./Avatar";
import { TryChange } from "./LimitPair";
import { CopyReport } from "./CopyReport";
import { Screen } from "./Screen";
import { Tabs } from "./Tabs";
import { button, Card, CardTitle, Chip, Meter } from "./ui";
import { useWide } from "./useWide";
import { doing, limits, pageName, people } from "./words";

type Hurt = {
  issue: Issue;
  proof: (Evidence & { seat: Seat })[];
  groups: { limit: (typeof limits)[number]; hit: number; total: number }[];
  only?: string;
  later: number;
};

function study(issue: Issue, seats: Seat[]): Hurt {
  const byId = new Map(seats.map((s) => [s.id, s]));
  const first = new Map<string, Evidence>();
  issue.evidence.forEach((e) => {
    if (!first.has(e.visit)) first.set(e.visit, e);
  });
  const proof = [...first].flatMap(([id, evidence]) => {
    const seat = byId.get(id);
    return seat ? [{ seat, ...evidence }] : [];
  });
  const went = seats.filter((s) => s.steps > 0);
  const groups = limits
    .map((limit) => ({
      limit,
      hit: proof.filter((p) => limit.has(p.seat.persona)).length,
      total: went.filter((s) => limit.has(s.persona)).length,
    }))
    .filter((g) => g.hit > 0);
  const every =
    proof.length * 2 <= went.length
      ? groups.find((g) => g.hit > 1 && g.hit === g.total && g.hit * 2 >= proof.length)
      : undefined;
  const just =
    proof.length > 1
      ? groups.find((g) => g.hit === proof.length && g.total < went.length)
      : undefined;
  groups.sort((a, b) => b.hit / b.total - a.hit / a.total || b.hit - a.hit);
  return {
    issue,
    proof,
    groups,
    later: Math.max(0, proof.filter((p) => p.seat.status === "left").length - issue.stopped),
    only: every
      ? `Everyone ${every.limit.who}`
      : just
        ? `Only people ${just.limit.who}`
        : undefined,
  };
}

export function Issues({
  issues,
  seats,
  run,
  reviews,
}: {
  reviews: Reviews;
  issues: Issue[];
  seats: Seat[];
  run: Run;
}) {
  const { crowd } = run;
  const params = useSearchParams();
  const asked = params.get("issue");
  const wide = useWide();
  const [tab, setTab] = useState<"all" | "left" | "slowed">("all");
  const left = issues.filter((i) => i.stopped > 0);
  const slowed = issues.filter((i) => !i.stopped);
  const filtered = tab === "left" ? left : tab === "slowed" ? slowed : issues;
  const shown = (filtered.length ? filtered : issues).map((i) => study(i, seats));
  const open = shown.find((h) => String(h.issue.rank) === asked);
  const now = open ?? shown.find((h) => h.issue.id === reviews.last) ?? shown[0];

  function pick(rank: number, button: HTMLElement) {
    const close = !wide && open?.issue.rank === rank;
    history.replaceState(null, "", `?issue=${close ? 0 : rank}`);
    if (!wide)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => button.scrollIntoView({ block: "start" })),
      );
  }

  return (
    <Card id="problems">
      <div className="p-5 sm:p-6">
        <CardTitle
          note={
            issues.length
              ? "Confirmed problems come first. Check the replay before you decide."
              : "All reported problems have been dismissed."
          }
          action={
            left.length > 0 &&
            slowed.length > 0 && (
              <Tabs
                label="Show"
                tabs={[
                  { id: "all", label: "All", count: issues.length },
                  { id: "left", label: "Gave up", count: left.length },
                  { id: "slowed", label: "Slowed", count: slowed.length },
                ]}
                value={tab}
                onChange={setTab}
              />
            )
          }
        >
          What to fix first
        </CardTitle>
      </div>
      {shown.length > 0 && (
        <div className="border-t border-line lg:grid lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)]">
          <div className="border-line lg:border-r">
            <ol className="lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:overflow-y-auto">
              {shown.map((hurt, i) => {
                const { issue, only, later } = hurt;
                const mine = hurt === now;
                const on = mine && (wide || !!open);
                return (
                  <li key={issue.id} className="border-b border-line max-lg:last:border-0">
                    <button
                      type="button"
                      id={`issue-${issue.id}`}
                      aria-expanded={on}
                      aria-controls={on ? "problem" : undefined}
                      onClick={(e) => pick(issue.rank, e.currentTarget)}
                      className={`flex w-full gap-3.5 px-5 py-4 text-left transition-colors hover:bg-tint focus-visible:-outline-offset-2 sm:px-6 ${on ? "bg-tint-strong hover:bg-tint-strong" : ""}`}
                    >
                      <span className="w-5 shrink-0 pt-px font-mono text-sm text-muted tabular-nums">
                        {i + 1}
                      </span>
                      <span className="min-w-0 grow">
                        <span className="block leading-snug font-medium">{issue.title}</span>
                        <span className="mt-1 flex flex-wrap gap-x-2 text-sm text-muted">
                          {issue.stopped > 0 ? (
                            <span className="text-bad">{issue.stopped} gave up</span>
                          ) : (
                            <span>
                              Slowed {issue.visitors}
                              {later > 1 && later === issue.visitors && (
                                <span className="text-bad">, all left later</span>
                              )}
                            </span>
                          )}
                          <span className="truncate">{pageName(issue.page)}</span>
                        </span>
                        {issue.review && (
                          <span className="mt-1 block text-sm font-medium text-ink-2">
                            {labels[issue.review]}
                          </span>
                        )}
                        {only && <span className="block text-sm text-ink-2">{only}</span>}
                        <Meter
                          className="mt-2.5 h-1.5"
                          parts={[
                            { value: issue.stopped, mood: "bad" },
                            { value: issue.visitors - issue.stopped, mood: "ok" },
                          ]}
                          max={crowd}
                        />
                      </span>
                      <ChevronDown
                        size={16}
                        strokeWidth={1.75}
                        className={`mt-1 shrink-0 text-muted transition-transform lg:hidden ${on ? "rotate-180" : ""}`}
                      />
                    </button>
                    {!wide && mine && open && (
                      <div id="problem" className="min-w-0">
                        <Detail key={issue.id} hurt={hurt} run={run} reviews={reviews} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          {wide && (
            <div id="problem" className="min-w-0 max-lg:hidden">
              <Detail key={now.issue.id} hurt={now} run={run} reviews={reviews} />
            </div>
          )}
        </div>
      )}
      <Dismissed reviews={reviews} requested={params.get("dismissed")} />
    </Card>
  );
}

function Detail({
  hurt: { issue, proof, groups, only, later },
  run,
  reviews,
}: {
  hurt: Hurt;
  run: Run;
  reviews: Reviews;
}) {
  const { id: runId, crowd } = run;
  const [at, setAt] = useState(0);
  const one = proof[at];
  const tall = one && one.seat.persona.device !== "laptop";
  return (
    <div className="animate-rise p-5 max-lg:border-t max-lg:border-line sm:p-6 lg:sticky lg:top-16">
      <h3 className="text-xl font-semibold tracking-tight max-lg:sr-only">{issue.title}</h3>
      <div className="flex flex-wrap gap-2 lg:mt-3">
        {issue.stopped > 0 && <Chip mood="bad">{issue.stopped} gave up</Chip>}
        <Chip>
          Hit {issue.visitors} of {crowd}
        </Chip>
        {later > 0 && <Chip>{later} left later</Chip>}
        {only && <Chip>{only}</Chip>}
        <Chip>{pageName(issue.page)}</Chip>
      </div>
      <div className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-2">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-medium">
            <TriangleAlert size={16} strokeWidth={1.75} className="text-tone-orange" />
            What happens
          </h4>
          <p className="mt-1.5 text-ink-2">{issue.why}</p>
        </div>
        <div>
          <h4 className="flex items-center gap-2 text-sm font-medium">
            <Wrench size={16} strokeWidth={1.75} className="text-tone-green" />
            How to fix it
          </h4>
          <p className="mt-1.5 text-ink-2">{issue.fix}</p>
        </div>
      </div>
      {one && (
        <div className="mt-6 border-t border-line pt-5">
          <h4 className="text-sm font-medium">{people(proof.length)} hit this</h4>
          <ul className="mt-2.5 -ml-1 flex flex-wrap">
            {proof.map(({ seat }, i) => (
              <li key={seat.id}>
                <button
                  type="button"
                  aria-pressed={i === at}
                  aria-label={`${seat.persona.name}, ${doing(seat)}`}
                  title={seat.persona.name}
                  onClick={() => setAt(i)}
                  className="grid size-11 place-items-center rounded-full transition-colors hover:bg-tint-strong aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-inset"
                >
                  <Avatar persona={seat.persona} status={seat.status} size={34} />
                </button>
              </li>
            ))}
          </ul>
          <div className={`mt-4 grid gap-5 ${tall ? "sm:grid-cols-[16rem_1fr]" : ""}`}>
            <Screen
              box={one.box}
              gone={one.seat.shots_gone}
              visit={one.seat.id}
              n={one.n}
              device={one.seat.persona.device}
              page={issue.page}
              alt={`What ${one.seat.persona.name} saw when this happened`}
            />
            <div className={tall ? "grid content-start gap-6" : "grid gap-6 md:grid-cols-2"}>
              <div>
                <p className="font-medium">
                  {one.seat.persona.name}, {one.seat.persona.age}{" "}
                  <span className="font-normal text-muted">{doing(one.seat)}</span>
                </p>
                {one.snag && <p className="mt-1.5 text-sm text-bad">{one.snag}</p>}
                {one.thought && <p className="mt-1.5 text-sm text-ink-2">“{one.thought}”</p>}
                {one.seat.ending && <p className="mt-1.5 text-sm text-muted">{one.seat.ending}</p>}
              </div>
              <div>
                <h4 className="text-sm font-medium">Who it hurt</h4>
                <ul className="mt-2.5 grid gap-2.5">
                  {groups.slice(0, 4).map(({ limit, hit, total }) => (
                    <li key={limit.id} className="text-sm">
                      <span className="flex justify-between gap-3">
                        <span className="text-ink-2">{limit.label}</span>
                        <span className="text-muted tabular-nums">
                          {hit} of {total}
                        </span>
                      </span>
                      <Meter
                        className="mt-1 h-1"
                        parts={[{ value: hit, mood: "ok" }]}
                        max={total}
                      />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-center gap-2 md:col-span-full">
                <Link
                  href={`/run/${runId}/visitor/${one.seat.id}?step=${one.n}&issue=${issue.rank}`}
                  className={button.quiet}
                >
                  <CirclePlay size={16} strokeWidth={1.75} />
                  Watch from this step
                </Link>
                <CopyReport
                  disabled={reviews.saving === issue.id}
                  key={one.visit + issue.review}
                  run={runId}
                  issue={issue.id}
                  visit={one.visit}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      <ProblemReview issue={issue} reviews={reviews} />
      {one && <TryChange key={"retry" + one.visit} run={run} issue={issue.id} seat={one.seat} />}
    </div>
  );
}
