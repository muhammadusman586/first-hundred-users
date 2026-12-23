import Link from "next/link";
import { successRule } from "@/lib/policy";
import type { comparison } from "@/lib/compare";
import type { Issue } from "@/lib/types";
import type { Seat, Snapshot } from "@/lib/views";
import { ArrowRight, ArrowUpRight, Ban, CircleHelp, Equal, Info, Minus, Play, Plus } from "lucide-react";
import { Avatar } from "./Avatar";
import { button, Card, CardTitle, Empty, IconTile, Meter, PageHeader, Stat } from "./ui";
import { pageName } from "./words";

type Result = NonNullable<Awaited<ReturnType<typeof comparison>>>;
const labels = { reached: "Got there", left: "Gave up", failed: "Failed", stopped: "Stopped", visiting: "Visiting", waiting: "Waiting" };
const sections = [
  ["gone", Minus, "Gone from the report", "All affected visitors returned to the relevant pages. We found no match."],
  ["still", Equal, "Still there", "Both visits show signs of the same problem."],
  ["uncertain", CircleHelp, "Can’t tell", "Check the replays. A possible match may also appear under another problem."],
  ["new", Plus, "Newly noticed", "We found no matching report in the earlier visit."],
  ["unreached", Ban, "Not reached this time", "Some or all affected visitors missed a page where this happened."],
] as const;

function Score({ label, data }: { label: string; data: Snapshot }) {
  const reached = data.seats.filter(s => s.status === "reached").length;
  const finished = reached + data.seats.filter(s => s.status === "left").length;
  return (
    <Link href={`/run/${data.run.id}`} className="rounded-xl">
      <Stat
        className="h-full transition-colors hover:border-ink/30"
        icon={ArrowUpRight}
        label={`${label} visit · got there`}
        value={reached}
        of={finished}
        note={finished < data.run.crowd && `${data.run.crowd - finished} unfinished and excluded`}
      >
        <Meter max={finished} parts={[{ value: reached, mood: "good" }]} />
      </Stat>
    </Link>
  );
}

function Proof({ label, data, issue }: { label: string; data: Snapshot; issue: Issue }) {
  const people = new Map(data.seats.map(s => [s.id, s]));
  const links = issue.evidence.map(e => (
    <Link key={`${e.visit}-${e.n}`} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1.5 font-medium transition-colors hover:bg-tint-strong" href={`/run/${data.run.id}/visitor/${e.visit}?step=${e.n}`}>
      <Play size={14} aria-hidden />{people.get(e.visit)?.persona.name} <span className="text-muted">· Step {e.n}</span>
    </Link>
  ));
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="min-w-32 text-muted">{label} · {issue.visitors} affected</span>
      {links.slice(0, 3)}
      {links.length > 3 && (
        <details className="group open:basis-full">
          <summary className="list-none rounded-md px-2 py-1.5 font-medium hover:bg-tint-strong">
            <span className="group-open:hidden">+{links.length - 3} more {links.length === 4 ? "replay" : "replays"}</span>
            <span className="hidden group-open:inline">Show fewer replays</span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">{links.slice(3)}</div>
        </details>
      )}
    </div>
  );
}

function Outcome({ seat, id, label }: { seat: Seat; id: string; label: string }) {
  const text = <><span className="sr-only">{label} </span>{labels[seat.status]}</>;
  return seat.steps ? <Link className="underline decoration-line underline-offset-4 hover:decoration-current" href={`/run/${id}/visitor/${seat.id}`}>{text}</Link> : <span>{text}</span>;
}

export function Comparison({ before, after, groups, changed }: Result) {
  return (
    <div className="wrap-anywhere">
      <PageHeader
        eyebrow="Visit comparison"
        title={new URL(after.run.url).host}
        note={`Same ${after.run.crowd} AI visitors · ${after.run.goal} · ${successRule(after.run.may_submit)}`}
        actions={<Link href={`/run/${after.run.id}`} className={button.quiet}>Review repeat visit <ArrowUpRight size={16} aria-hidden /></Link>}
      />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Score label="Earlier" data={before} />
        <Score label="Repeat" data={after} />
      </div>
      <p className="mt-4 flex items-start gap-2 text-sm/4 text-muted"><Info size={16} className="shrink-0" aria-hidden />Small crowds can take different paths. A missing report doesn’t prove a fix. Check the replays.</p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section>
          <CardTitle note="We check recorded snags, controls and page paths. Similar problems can be mixed up or missed.">Reported problems</CardTitle>
          {!before.issues.length && !after.issues.length ? (
            <div className="mt-4"><Empty icon={Info} title="Neither crowd reported a problem." /></div>
          ) : sections.map(([key, icon, title, detail]) => (
            <Card key={key} className="mt-5 text-sm">
              <header className="flex items-center gap-3 p-5">
                <IconTile icon={icon} />
                <div className="flex-1">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-0.5 text-xs text-muted">{groups[key].length ? detail : "No problems in this group."}</p>
                </div>
                <span className="font-mono text-muted">{groups[key].length}</span>
              </header>
              {groups[key].map(({ before: a, after: b, coverage, candidates }) => {
                const issue = b ?? a!;
                return (
                  <article key={issue.id} className="border-t border-line p-5">
                    <h4 className="font-medium">{issue.title} <code className="ml-1 text-xs text-muted">{pageName(issue.page)}</code></h4>
                    {a && b && a.title !== b.title && <p className="mt-1 text-xs text-muted">Earlier wording · {a.title}</p>}
                    {coverage && (
                      <p className="mt-1 text-xs text-muted">
                        {coverage.returned} of {coverage.affected} affected {coverage.affected === 1 ? "visitor" : "visitors"} returned to where they hit this problem.
                      </p>
                    )}
                    {key === "uncertain" && !coverage && <p className="mt-1 text-xs text-muted">We couldn’t verify every affected visitor’s return.</p>}
                    {a && <Proof label="Before" issue={a} data={before} />}
                    {b && <Proof label="After" issue={b} data={after} />}
                    {candidates?.map(candidate => (
                      <div key={candidate.id} className="mt-4 border-l-2 border-line pl-3">
                        <p className="text-xs text-muted">Possible match · <code>{pageName(candidate.page)}</code></p>
                        <p className="mt-1">{candidate.title}</p>
                        <Proof label="After" issue={candidate} data={after} />
                      </div>
                    ))}
                  </article>
                );
              })}
            </Card>
          ))}
        </section>
        <Card className="text-sm">
          <div className="p-5">
            <CardTitle action={<span className="font-mono text-muted">{changed.length}</span>}>Changed outcomes</CardTitle>
            {!changed.length && <p className="mt-2 text-muted">Everyone had the same outcome both times.</p>}
          </div>
          {changed.map(({ before: a, after: b }) => (
            <div key={a.id} className="flex items-start gap-3 border-t border-line p-5">
              <Avatar persona={b.persona} status={b.status} />
              <div>
                <p className="flex flex-wrap items-center gap-2 font-medium">{b.persona.name} <span className="text-xs font-normal text-muted">#{b.seat} · {b.persona.device}</span></p>
                <p className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Outcome seat={a} id={before.run.id} label="Before" />
                  <ArrowRight size={14} aria-hidden className="text-muted" />
                  <span className={b.status === "reached" ? "text-good" : b.status === "left" ? "text-bad" : "text-muted"}><Outcome seat={b} id={after.run.id} label="After" /></span>
                </p>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
