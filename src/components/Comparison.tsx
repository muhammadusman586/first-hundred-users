import Link from "next/link";
import type { comparison } from "@/lib/compare";
import type { Issue } from "@/lib/types";
import type { Seat, Snapshot } from "@/lib/views";
import { Person } from "./Person";

type Result = NonNullable<Awaited<ReturnType<typeof comparison>>>;
const labels = { reached: "Got there", left: "Gave up", failed: "Failed", stopped: "Stopped", visiting: "Visiting", waiting: "Waiting" };
const link = "font-semibold text-go underline decoration-go/40 underline-offset-4 hover:decoration-go";
const sections = [
  ["gone", "Gone from the report", "The page was visited, but we found no match."],
  ["still", "Still there", "The recordings suggest the same problem."],
  ["new", "New this time", "We found no match in the earlier report."],
  ["unreached", "Not reached this time", "The crowd missed at least one page where this happened."],
] as const;

function Score({ label, data }: { label: string; data: Snapshot }) {
  const reached = data.seats.filter(s => s.status === "reached").length;
  const finished = reached + data.seats.filter(s => s.status === "left").length;
  return (
    <div className="rounded-2xl bg-floor p-5">
      <Link href={`/run/${data.run.id}`} className={link}>{label} visit ↗</Link>
      <p className="mt-2 text-2xl font-bold tracking-tight">{reached} of {finished} got there</p>
      <div className="mt-3 flex gap-px" aria-hidden>
        {data.seats.map(s => <span key={s.id} className={`h-2 flex-1 rounded-full ${s.status === "reached" ? "bg-there" : s.status === "left" ? "bg-soft/50" : "bg-white"}`} />)}
      </div>
      {finished < data.run.crowd && <p className="mt-2 text-sm text-soft">{data.run.crowd - finished} unfinished and excluded</p>}
    </div>
  );
}

function Proof({ label, data, issue }: { label: string; data: Snapshot; issue: Issue }) {
  const people = new Map(data.seats.map(s => [s.id, s]));
  return (
    <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className="text-soft">{label} · {issue.visitors} affected</span>
      {issue.evidence.map(e => (
        <Link key={`${e.visit}-${e.n}`} className={link} href={`/run/${data.run.id}/visitor/${e.visit}?step=${e.n}`}>
          {people.get(e.visit)?.persona.name} · Step {e.n}
        </Link>
      ))}
    </div>
  );
}

function Outcome({ seat, id }: { seat: Seat; id: string }) {
  return seat.steps ? <Link className={link} href={`/run/${id}/visitor/${seat.id}`}>{labels[seat.status]}</Link> : <span>{labels[seat.status]}</span>;
}

export function Comparison({ before, after, groups, changed }: Result) {
  return (
    <div className="pt-4 wrap-anywhere">
      <p className="text-soft">{new URL(after.run.url).host} · Same {after.run.crowd} AI visitors</p>
      <h1 className="mt-1 text-4xl font-bold tracking-tight">What changed?</h1>
      <p className="mt-2 text-soft">Goal · {after.run.goal}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Score label="Earlier" data={before} />
        <Score label="Repeat" data={after} />
      </div>
      <p className="mt-3 text-soft">Small crowds can take different paths. A missing report doesn’t prove a fix. Check the replays before drawing conclusions.</p>
      <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_21rem]">
        <section>
          <h2 className="text-2xl font-bold tracking-tight">What got in their way</h2>
          <p className="mt-1 text-sm text-soft">We compare recorded snags on the same path. Similar problems can be mixed up or missed.</p>
          {sections.map(([key, title, detail]) => (
            <section key={key} className="mt-6 border-t border-line pt-4">
              <h3 className="text-lg font-bold">{title} <span className="ml-1 rounded-md bg-floor px-2 py-1 text-sm">{groups[key].length}</span></h3>
              <p className="mt-1 text-sm text-soft">{detail}</p>
              {groups[key].map(({ before: a, after: b }) => {
                const issue = b ?? a!;
                return (
                  <article key={issue.id} className="mt-3 rounded-xl border border-line bg-white p-4">
                    <h4 className="font-bold">{issue.title} <span className="ml-1 font-normal text-soft">{issue.page}</span></h4>
                    {a && b && a.title !== b.title && <p className="text-sm text-soft">Earlier wording · {a.title}</p>}
                    {a && <Proof label="Before" issue={a} data={before} />}
                    {b && <Proof label="After" issue={b} data={after} />}
                  </article>
                );
              })}
            </section>
          ))}
        </section>
        <section className="rounded-2xl bg-floor p-5 max-lg:row-start-1">
          <h2 className="text-xl font-bold tracking-tight">Different outcomes · {changed.length}</h2>
          {changed.length === 0 && <p className="mt-2 text-soft">Everyone had the same outcome both times.</p>}
          {changed.map(({ before: a, after: b }) => (
            <div key={a.id} className="mt-4 flex items-center gap-3 border-t border-line pt-4">
              <Person seat={b.seat} persona={b.persona} status={b.status} />
              <div>
                <p><b>{b.persona.name}</b> <span className="text-sm text-soft">#{b.seat} · {b.persona.device}</span></p>
                <p className="text-sm"><Outcome seat={a} id={before.run.id} /> → <Outcome seat={b} id={after.run.id} /></p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
