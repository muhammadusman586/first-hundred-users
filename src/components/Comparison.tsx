import { labels } from "@/lib/review";
import { breakdown, outcome, outcomes } from "@/lib/outcomes";
import Link from "next/link";
import { successRule } from "@/lib/policy";
import type { comparison } from "@/lib/compare";
import type { Issue } from "@/lib/types";
import type { Seat, Snapshot } from "@/lib/views";
import { ArrowRight, ArrowUpRight, Ban, Check, CircleHelp, Equal, Info, Plus } from "lucide-react";
import { Avatar } from "./Avatar";
import { Fold } from "./Fold";
import { button, Card, Empty, IconTile, Meter, PageHeader } from "./ui";
import { pageName } from "./words";

type Result = NonNullable<Awaited<ReturnType<typeof comparison>>>;

const sections = [
  ["still", Equal, "amber", "Still there", "Both visits show signs of the same problem."],
  ["new", Plus, "rose", "Newly noticed", "We found no matching report in the earlier visit."],
  [
    "uncertain",
    CircleHelp,
    "orange",
    "Can’t tell",
    "Check the replays. A possible match may also appear under another problem.",
  ],
  [
    "unreached",
    Ban,
    "plain",
    "Not reached this time",
    "Some or all affected visitors missed a page where this happened.",
  ],
  [
    "gone",
    Check,
    "green",
    "Gone from the report",
    "All affected visitors returned to the relevant pages. We found no match.",
  ],
] as const;

function Score({ label, data }: { label: string; data: Snapshot }) {
  const reached = data.seats.filter((s) => s.status === "reached").length;
  const detail = breakdown(data.seats);
  const finished = reached + data.seats.filter((s) => s.status === "left").length;
  return (
    <div className="min-w-0 p-5 sm:p-6">
      <Link
        href={`/run/${data.run.id}`}
        className="touch group inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        {label} visit
        <ArrowUpRight size={14} aria-hidden />
      </Link>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
        <span className="font-mono text-4xl font-medium tracking-tight tabular-nums">
          {reached}
        </span>
        <span className="text-muted">of {finished} got there</span>
      </p>
      {detail && <p className="mt-1 text-sm text-ink-2">{detail}</p>}
      {finished < data.run.crowd && (
        <p className="mt-1 text-sm text-ok">{data.run.crowd - finished} unfinished and excluded</p>
      )}
      <Meter className="mt-4 h-2" max={finished} parts={[{ value: reached, mood: "good" }]} />
      <ul className="mt-5 flex flex-wrap gap-1.5">
        {data.seats.slice(0, 25).map((s) => (
          <li key={s.id} title={`${s.persona.name}: ${outcomes[outcome(s)]}`}>
            <Avatar persona={s.persona} status={s.status} size={34} />
            <span className="sr-only">
              {s.persona.name}: {outcomes[outcome(s)]}
            </span>
          </li>
        ))}
        {data.seats.length > 25 && (
          <li className="self-center pl-1 text-sm text-muted">+{data.seats.length - 25}</li>
        )}
      </ul>
    </div>
  );
}

function Proof({ label, data, issue }: { label: string; data: Snapshot; issue: Issue }) {
  const people = new Map(data.seats.map((s) => [s.id, s]));
  const links = issue.evidence.map((e) => {
    const seat = people.get(e.visit);
    return (
      <Link
        key={`${e.visit}-${e.n}`}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line py-1 pr-3 pl-1 font-medium transition-colors hover:bg-tint-strong max-sm:min-h-11"
        href={`/run/${data.run.id}/visitor/${e.visit}?step=${e.n}`}
      >
        {seat && <Avatar persona={seat.persona} status={seat.status} mark={false} size={26} />}
        {seat?.persona.name} <span className="font-normal text-muted">step {e.n}</span>
      </Link>
    );
  });
  return (
    <div className="text-xs">
      <p className="text-muted">
        <span className="lg:sr-only">{label} · </span>
        <span className="font-mono text-ink tabular-nums">{issue.visitors}</span> affected
        <span className="ml-2 font-medium text-ink-2">
          {issue.review ? labels[issue.review] : "Unreviewed"}
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {links.slice(0, 3)}
        {links.length > 3 && (
          <details className="group open:basis-full">
            <summary className="flex min-h-9 list-none items-center rounded-md px-2 font-medium text-muted hover:text-ink max-sm:min-h-11">
              <span className="group-open:hidden">
                +{links.length - 3} more {links.length === 4 ? "replay" : "replays"}
              </span>
              <span className="hidden group-open:inline">Show fewer replays</span>
            </summary>
            <div className="mt-1 flex flex-wrap gap-1.5">{links.slice(3)}</div>
          </details>
        )}
      </div>
    </div>
  );
}

function Outcome({ seat, id, label }: { seat: Seat; id: string; label: string }) {
  const text = (
    <>
      <span className="sr-only">{label} </span>
      {outcomes[outcome(seat)]}
    </>
  );
  return seat.steps ? (
    <Link
      className="underline decoration-line underline-offset-4 hover:decoration-current"
      href={`/run/${id}/visitor/${seat.id}`}
    >
      {text}
    </Link>
  ) : (
    <span>{text}</span>
  );
}

const columns = "lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-6";

export function Comparison({ before, after, groups, changed }: Result) {
  const dismissed = [before, after].flatMap((data) =>
    data.issues.filter((i) => i.review === "dismissed").map((issue) => ({ data, issue })),
  );
  const found = sections.filter(([key]) => groups[key].length > 0);
  return (
    <div className="wrap-anywhere">
      <PageHeader
        eyebrow="Visit comparison"
        title={new URL(after.run.url).host}
        note={`Same ${after.run.crowd} AI visitors · ${after.run.goal} · ${successRule(after.run.may_submit)}`}
        actions={
          <Link href={`/run/${after.run.id}`} className={button.quiet}>
            Open repeat visit <ArrowUpRight size={16} aria-hidden />
          </Link>
        }
      />

      <Card className="mt-6">
        <div className="grid divide-line max-md:divide-y md:grid-cols-2 md:divide-x">
          <Score label="Earlier" data={before} />
          <Score label="Repeat" data={after} />
        </div>
        <div className="border-t border-line p-5 sm:px-6">
          <h2 className="text-sm font-medium">
            {changed.length ? (
              <>
                Changed outcomes{" "}
                <span className="ml-1 font-mono text-muted tabular-nums">{changed.length}</span>
              </>
            ) : (
              "Everyone had the same outcome both times"
            )}
          </h2>
          {changed.length > 0 && (
            <ul className="mt-3 grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
              {changed.map(({ before: a, after: b }) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                  <Avatar persona={b.persona} status={b.status} size={32} />
                  <span className="min-w-20 flex-1 truncate font-medium">{b.persona.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-muted">
                      <Outcome seat={a} id={before.run.id} label="Before" />
                    </span>
                    <ArrowRight size={14} aria-hidden className="text-muted" />
                    <span
                      className={
                        b.status === "reached"
                          ? "text-good"
                          : b.status === "left"
                            ? "text-bad"
                            : "text-muted"
                      }
                    >
                      <Outcome seat={b} id={after.run.id} label="After" />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <p className="mt-4 flex items-start gap-2 text-sm text-muted">
        <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
        Small crowds can take different paths. A missing report doesn’t prove a fix. Check the
        replays.
      </p>

      <h2 className="mt-10 text-lg font-semibold tracking-tight">Reported problems</h2>
      <p className="mt-0.5 text-sm text-muted">
        We check recorded snags, controls and page paths. Similar problems can be mixed up or
        missed.
      </p>
      {!found.length ? (
        <div className="mt-4">
          <Empty
            icon={Info}
            title={
              dismissed.length
                ? "All reported problems have been dismissed."
                : "Neither crowd reported a problem"
            }
          />
        </div>
      ) : (
        <>
          <ul className="mt-4 flex flex-wrap gap-2">
            {found.map(([key, icon, tone, title]) => (
              <li key={key}>
                <a
                  href={`#${key}`}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg border border-line bg-card pr-3.5 pl-1.5 text-sm transition-colors hover:bg-tint-strong max-sm:min-h-11"
                >
                  <IconTile icon={icon} tone={tone} />
                  <span className="font-mono font-medium tabular-nums">{groups[key].length}</span>
                  <span className="text-muted">{title}</span>
                </a>
              </li>
            ))}
          </ul>
          <Card className="mt-4 overflow-hidden text-sm">
            <div
              aria-hidden
              className={`border-b border-line px-6 py-2.5 text-xs font-medium text-muted max-lg:hidden ${columns}`}
            >
              <span>Problem</span>
              <span>Earlier visit</span>
              <span>Repeat visit</span>
            </div>
            {found.map(([key, , , title, detail]) => (
              <section key={key} id={key} className="scroll-mt-16 border-line not-last:border-b">
                <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-line bg-tint px-5 py-3 sm:px-6">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="text-muted">{detail}</p>
                </header>
                <Fold section={key} folded={key === "still" && found.length > 1}>
                  {groups[key].map(({ before: a, after: b, coverage, candidates }) => {
                    const issue = b ?? a!;
                    return (
                      <article key={issue.id} className={`grid gap-5 px-5 py-5 sm:px-6 ${columns}`}>
                        <div>
                          <h4 className="text-base leading-snug font-medium">{issue.title}</h4>
                          <code className="mt-1 block text-xs text-muted">
                            {pageName(issue.page)}
                          </code>
                          {a && b && a.title !== b.title && (
                            <p className="mt-2 text-xs text-muted">Earlier wording · {a.title}</p>
                          )}
                          {coverage && (
                            <p className="mt-2 text-xs text-muted">
                              {coverage.returned} of {coverage.affected} affected{" "}
                              {coverage.affected === 1 ? "visitor" : "visitors"} returned to where
                              they hit this problem.
                            </p>
                          )}
                          {key === "uncertain" && !coverage && (
                            <p className="mt-2 text-xs text-muted">
                              We couldn’t verify every affected visitor’s return.
                            </p>
                          )}
                        </div>
                        {a ? (
                          <Proof label="Before" issue={a} data={before} />
                        ) : (
                          <p className="text-xs text-muted">Not reported</p>
                        )}
                        <div className="grid content-start gap-5">
                          {b ? (
                            <Proof label="After" issue={b} data={after} />
                          ) : (
                            !candidates?.length && (
                              <p className="text-xs text-muted">
                                {key === "gone" ? "No match found" : "Not reported"}
                              </p>
                            )
                          )}
                          {candidates?.map((candidate) => (
                            <div key={candidate.id}>
                              <p className="text-xs text-muted">
                                Possible match · <code>{pageName(candidate.page)}</code>
                              </p>
                              <p className="mt-0.5 mb-2 font-medium">{candidate.title}</p>
                              <Proof label="After" issue={candidate} data={after} />
                            </div>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </Fold>
              </section>
            ))}
          </Card>
        </>
      )}
      {dismissed.length > 0 && (
        <details className="mt-4 rounded-xl border border-line bg-card px-5 text-sm">
          <summary className="min-h-11 py-3 font-medium text-muted">
            Dismissed ({dismissed.length})
          </summary>
          {dismissed.map(({ data, issue }) => (
            <Link
              key={issue.id}
              className="flex min-h-11 items-center border-t border-line py-2 hover:underline"
              href={`/run/${data.run.id}?dismissed=${issue.rank}#dismissed`}
            >
              {data === before ? "Earlier visit" : "Repeat visit"} · {issue.title}
            </Link>
          ))}
        </details>
      )}
    </div>
  );
}
