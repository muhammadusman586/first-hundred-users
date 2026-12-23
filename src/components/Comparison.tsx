import Link from "next/link";
import type { comparison } from "@/lib/compare";
import type { Issue } from "@/lib/types";
import type { Seat, Snapshot } from "@/lib/views";
import { Empty, eyebrow, Mark, panel } from "./CompareUI";

type Result = NonNullable<Awaited<ReturnType<typeof comparison>>>;
const labels = { reached: "Got there", left: "Gave up", failed: "Failed", stopped: "Stopped", visiting: "Visiting", waiting: "Waiting" };
const sections = [
  ["gone", "Gone from the report", "All affected visitors returned to the relevant pages. We found no match."],
  ["still", "Still there", "Both visits show signs of the same problem."],
  ["uncertain", "Can’t tell", "Check the replays. A possible match may also appear under another problem."],
  ["new", "New this time", "We found no matching report in the earlier visit."],
  ["unreached", "Not reached this time", "Some or all affected visitors missed a page where this happened."],
] as const;

function Score({ label, data }: { label: string; data: Snapshot }) {
  const reached = data.seats.filter(s => s.status === "reached").length;
  const finished = reached + data.seats.filter(s => s.status === "left").length;
  return (
    <Link href={`/run/${data.run.id}`} className={`${panel} group p-5 transition-colors hover:border-ink/30`}>
      <span className={`${eyebrow} flex items-center justify-between group-hover:text-ink`}>{label} visit <Mark name="open" /></span>
      <span className="mt-3 flex flex-wrap items-baseline gap-2">
        <b className="font-mono tabular-nums text-3xl font-medium tracking-tight">{reached}<span className="text-lg text-soft"> / {finished}</span></b>
        <span className="text-sm text-soft">got there</span>
      </span>
      <span className="mt-4 flex gap-px" aria-hidden>
        {data.seats.map(s => <span key={s.id} className={`h-1.5 flex-1 rounded-sm ${s.status === "reached" ? "bg-go" : s.status === "left" ? "bg-ink/15" : "border border-line"}`} />)}
      </span>
      {finished < data.run.crowd && <span className="mt-2 block text-sm text-soft">{data.run.crowd - finished} unfinished and excluded</span>}
    </Link>
  );
}

function Proof({ label, data, issue }: { label: string; data: Snapshot; issue: Issue }) {
  const people = new Map(data.seats.map(s => [s.id, s]));
  const links = issue.evidence.map(e => (
    <Link key={`${e.visit}-${e.n}`} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1.5 font-medium transition-colors hover:bg-ink/5" href={`/run/${data.run.id}/visitor/${e.visit}?step=${e.n}`}>
      <Mark name="replay" />{people.get(e.visit)?.persona.name} <span className="text-soft">· Step {e.n}</span>
    </Link>
  ));
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="min-w-32 text-soft">{label} · {issue.visitors} affected</span>
      {links.slice(0, 3)}
      {links.length > 3 && (
        <details className="group open:basis-full">
          <summary className="list-none rounded-md px-2 py-1.5 font-medium hover:bg-ink/5">
            <span className="group-open:hidden">+{links.length - 3} more</span>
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
    <div className="pt-4 text-sm wrap-anywhere">
      <p className={eyebrow}>Visit comparison</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{new URL(after.run.url).host}</h1>
      <p className="mt-2 text-soft">Same {after.run.crowd} AI visitors · {after.run.goal}</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Score label="Earlier" data={before} />
        <Score label="Repeat" data={after} />
      </div>
      <p className="mt-4 flex items-start gap-2 text-sm/4 text-soft"><Mark name="info" />Small crowds can take different paths. A missing report doesn’t prove a fix. Check the replays.</p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section>
          <h2 className="text-lg font-semibold tracking-tight">Reported problems</h2>
          <p className="mt-1 text-soft">We check recorded snags, controls and page paths. Similar problems can be mixed up or missed.</p>
          {!before.issues.length && !after.issues.length ? (
            <div className={`${panel} mt-4`}><Empty message="Neither crowd reported a problem." id={after.run.id} /></div>
          ) : sections.map(([key, title, detail]) => (
            <section key={key} className={`${panel} mt-5`}>
              <header className="flex items-center gap-3 p-5">
                <span className="rounded-lg border border-line bg-ink/[.04] p-2"><Mark name={key} /></span>
                <div className="flex-1">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-0.5 text-xs text-soft">{groups[key].length ? detail : "No problems in this group."}</p>
                </div>
                <span className="font-mono text-soft">{groups[key].length}</span>
              </header>
              {groups[key].map(({ before: a, after: b, coverage, candidates }) => {
                const issue = b ?? a!;
                return (
                  <article key={issue.id} className="border-t border-line p-5">
                    <h4 className="font-medium">{issue.title} <code className="ml-1 text-xs text-soft">{issue.page}</code></h4>
                    {a && b && a.title !== b.title && <p className="mt-1 text-xs text-soft">Earlier wording · {a.title}</p>}
                    {coverage && (
                      <p className="mt-1 text-xs text-soft">
                        {coverage.returned} of {coverage.affected} affected {coverage.affected === 1 ? "visitor" : "visitors"} returned to where they hit this problem.
                      </p>
                    )}
                    {key === "uncertain" && !coverage && <p className="mt-1 text-xs text-soft">We couldn’t verify every affected visitor’s return.</p>}
                    {a && <Proof label="Before" issue={a} data={before} />}
                    {b && <Proof label="After" issue={b} data={after} />}
                    {candidates?.map(candidate => (
                      <div key={candidate.id} className="mt-4 border-l-2 border-line pl-3">
                        <p className="text-xs text-soft">Possible match · <code>{candidate.page}</code></p>
                        <p className="mt-1">{candidate.title}</p>
                        <Proof label="After" issue={candidate} data={after} />
                      </div>
                    ))}
                  </article>
                );
              })}
            </section>
          ))}
        </section>
        <section className={`${panel} max-lg:row-start-1`}>
          <h2 className="flex justify-between gap-2 p-5 font-semibold">Changed outcomes <span className="font-mono font-normal text-soft">{changed.length}</span></h2>
          {!changed.length && <Empty message="Everyone had the same outcome both times." id={after.run.id} />}
          {changed.map(({ before: a, after: b }) => (
            <div key={a.id} className="border-t border-line p-5">
              <p className="flex flex-wrap items-center gap-2 font-medium">{b.persona.name} <span className="text-xs font-normal text-soft">#{b.seat} · {b.persona.device}</span></p>
              <p className="mt-1.5 flex flex-wrap items-center gap-2">
                <Outcome seat={a} id={before.run.id} label="Before" />
                <span aria-hidden className="text-soft">→</span>
                <span className={b.status === "reached" ? "text-there" : b.status === "left" ? "text-stuck" : "text-soft"}><Outcome seat={b} id={after.run.id} label="After" /></span>
              </p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
