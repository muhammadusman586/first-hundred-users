"use client";
import { CircleAlert, CircleCheck, Footprints, House, Square, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { breakdown } from "@/lib/outcomes";
import { successRule } from "@/lib/policy";
import type { Seat, Snapshot } from "@/lib/views";
import { Avatar } from "./Avatar";
import { Groups } from "./Groups";
import { activeIssue } from "@/lib/review";
import { useReviews } from "./ProblemReview";
import { Issues } from "./Issues";
import { Journey } from "./Journey";
import { LimitPair, pairTitle } from "./LimitPair";
import { LiveWall } from "./LiveWall";
import { OnTheWay } from "./OnTheWay";
import { Problem } from "./Problem";
import { button, Card, CardTitle, Chip, Empty, Facts, PageHeader } from "./ui";
import { useConfirm } from "./useConfirm";
import { useRun } from "./useRun";
import { VisitAgain } from "./VisitAgain";
import { Visitors } from "./Visitors";
import { pageName, people } from "./words";

const states = {
  visiting: "Live",
  reading: "Reading notes",
  done: "Finished",
  stopped: "Stopped",
  failed: "Could not finish",
};

const moods = {
  visiting: "brand",
  reading: "brand",
  done: "good",
  stopped: "ok",
  failed: "bad",
} as const;

export function Crowd({ first, limited: crowdLimited }: { first: Snapshot; limited?: boolean }) {
  const {
    data: { run, seats, pages, issues, pair, away },
    live,
    lost,
  } = useRun(first);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm(busy);
  const title = useRef<HTMLSpanElement>(null);
  const [error, setError] = useState("");
  const count = (status: Seat["status"]) => seats.filter((s) => s.status === status).length;
  const reached = count("reached"),
    left = count("left"),
    inside = count("visiting"),
    waiting = count("waiting");
  const walked = seats
    .filter((s) => s.status === "reached" || s.status === "left")
    .map((s) => s.steps)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const middle = walked.length
    ? (walked[(walked.length - 1) >> 1] + walked[walked.length >> 1]) / 2
    : 0;
  const split = !live && reached > 0 && left > 0;
  const worst = pages
    .map(({ page }) => ({
      page,
      n: seats.filter((s) => s.status === "left" && s.last_page === page).length,
    }))
    .sort((a, b) => b.n - a.n)[0];
  const reviews = useReviews(run.id, issues);
  const activeProblems = reviews.issues.filter(activeIssue);
  const leavers = activeProblems.filter((i) => i.stopped > 0).length;
  const host = new URL(run.url).host;
  const been = seats.filter((s) => s.steps > 0).length;

  const active = run.status === "visiting" && inside + waiting > 0;
  const back = live && !active;
  const closing = back && run.status === "visiting";

  const single = !live && run.changed_limit && pair && seats[0] ? run.changed_limit : undefined;

  const limited = run.stop_reason === "limited";
  const empty =
    (run.status === "stopped" || run.status === "failed") &&
    seats.every(
      (seat) =>
        !seat.steps &&
        (limited || !seat.last_page) &&
        seat.status !== "reached" &&
        seat.status !== "left",
    );
  const headline = limited
    ? "OpenAI limited every visitor"
    : empty
      ? run.status === "stopped"
        ? "Stopped before anyone got in"
        : "Nobody could get in"
      : single
        ? pairTitle(seats[0], single)
        : active
          ? !been && reached + left === 0
            ? "Visitors are on their way"
            : `${inside} inside, ${seats.length - inside - waiting} of ${run.crowd} finished`
          : back
            ? "Everyone is back"
            : run.status === "failed"
              ? "The visit could not finish"
              : `${reached} of ${run.crowd} got there`;

  async function ask(path: string, method: string, sorry: string) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/runs/${run.id}${path}`, { method }).catch(() => null);
    setBusy(false);
    if (!response?.ok) setError(sorry);
    return response?.ok;
  }
  const settle = async (path: string, sorry: string) => {
    const ok = await ask(path, "POST", sorry);
    if (ok) title.current?.focus();
  };
  const goHome = () => settle("/stop?only=visitors", "Could not send them home. Try again.");
  const stop = () => settle("/stop", "Could not stop this visit. Try again.");
  const remove = async () => {
    if (!confirm.settled()) return;
    if (await ask("", "DELETE", "Could not delete this visit. Try again.")) {
      router.push("/app/visits");
      router.refresh();
    }
  };

  const header = (
    <>
      <PageHeader
        eyebrow={
          <>
            <a
              href={run.url}
              target="_blank"
              rel="noreferrer"
              className="touch -my-2 py-2 tracking-normal text-ink-2 normal-case underline decoration-line underline-offset-4 hover:decoration-ink"
            >
              {host}
            </a>
            <Chip mood={moods[run.status]} live={live && !closing}>
              {closing ? "Wrapping up" : states[run.status]}
            </Chip>
          </>
        }
        title={
          <span ref={title} tabIndex={-1} aria-live="polite" className="outline-none">
            {headline}
          </span>
        }
        note={
          empty ? (
            run.goal
          ) : (
            <>
              {run.goal}
              {single && ` · AI cost $${run.cost.toFixed(2)}`}
              <details className="text-sm">
                <summary className="inline-flex min-h-8 items-center underline decoration-line underline-offset-4 hover:text-ink max-sm:min-h-11">
                  What counts as getting there?
                </summary>
                <p className="pb-1 text-ink-2">{successRule(run.may_submit)}</p>
              </details>
            </>
          )
        }
        actions={
          <>
            {active && (
              <button type="button" onClick={goHome} disabled={busy} className={button.quiet}>
                <House size={16} strokeWidth={1.75} />
                Send everyone home
              </button>
            )}
            {run.status === "reading" && (
              <button type="button" onClick={stop} disabled={busy} className={button.quiet}>
                <Square size={16} strokeWidth={1.75} />
                Stop
              </button>
            )}
            {(!live || back) && !confirm.asking && (
              <button
                type="button"
                ref={confirm.opener}
                onClick={confirm.ask}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-tint-strong hover:text-bad max-sm:-ml-3 max-sm:min-h-11"
              >
                <Trash2 size={16} strokeWidth={1.75} />
                Delete
              </button>
            )}
            {(!live || back) && confirm.asking && (
              <>
                <button
                  type="button"
                  ref={confirm.safe}
                  onClick={confirm.cancel}
                  disabled={busy}
                  className={button.quiet}
                >
                  Keep it
                </button>
                <button
                  type="button"
                  onClick={remove}
                  disabled={busy}
                  className={`${button.quiet} text-bad`}
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                  Delete for good
                </button>
              </>
            )}
          </>
        }
      />
      {error && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {error}
        </p>
      )}
      {lost && live && (
        <p role="status" className="mt-4 text-sm text-ok">
          Lost touch with the visitors. Trying again.
        </p>
      )}
      {away && active && been > 0 && !lost && (
        <p role="status" className="mt-4 text-sm text-ok">
          Visitors are offline right now. Your visit will carry on when they are back.
        </p>
      )}
    </>
  );

  if (empty)
    return (
      <>
        {header}
        <RestartVisit run={run} />
      </>
    );

  return (
    <>
      {header}
      {limited ? (
        <RestartVisit run={run} />
      ) : (
        run.problem && (
          <Card role="alert" className="mt-6 flex items-start gap-3 p-4 text-ink-2">
            <CircleAlert size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-bad" />
            <Problem text={run.problem} />
          </Card>
        )
      )}

      {!live &&
        run.changed_limit &&
        (pair && seats[0] ? (
          <LimitPair pair={pair} seat={seats[0]} change={run.changed_limit} runId={run.id} />
        ) : (
          <p className="mt-5 text-muted">The original replay is no longer available.</p>
        ))}

      {!single && been > 0 && (
        <div className="mt-6">
          <Facts
            facts={[
              {
                label: "Got there",
                value: `${reached}/${run.crowd}`,
                note: reached ? (
                  <span className="whitespace-pre-line">{breakdown(seats, "\n")}</span>
                ) : undefined,
              },
              {
                label: "Gave up",
                value: `${left}/${run.crowd}`,
                note: worst?.n > 1 ? `Most on ${pageName(worst.page)}` : undefined,
              },
              active
                ? {
                    label: "Inside now",
                    value: inside,
                    note: waiting ? `${waiting} still to come` : undefined,
                  }
                : {
                    label: "Problems",
                    value: issues.length || run.status === "done" ? activeProblems.length : "–",
                    note: leavers
                      ? `${leavers} made someone leave`
                      : back
                        ? "Being listed"
                        : !issues.length && run.status !== "done"
                          ? "Notes not read"
                          : undefined,
                  },
              {
                label: "AI cost",
                value: `$${run.cost.toFixed(2)}`,
                note: `$${(run.cost / been).toFixed(3)} a visitor`,
              },
            ]}
          />
        </div>
      )}

      <div className="stagger mt-5 grid gap-5">
        {active && been > 0 && <LiveWall seats={seats} runId={run.id} />}
        {(back || (active && !been)) && (
          <OnTheWay
            at={back ? "reading" : "opening"}
            host={host}
            since={run.created_at}
            away={away && !lost}
          />
        )}
        {!live && issues.length > 0 && (
          <Issues reviews={reviews} issues={activeProblems} seats={seats} run={run} />
        )}
        {run.status === "done" && !issues.length && !single && (
          <Empty
            icon={reached ? CircleCheck : Footprints}
            title={reached ? "No problems reported" : "Nobody got there"}
            note={
              reached
                ? "AI visitors miss things, so try it with a real person too."
                : "Their notes don’t say why. Pick a visitor below to see where they stopped."
            }
          />
        )}
        {run.status === "done" && !single && <VisitAgain run={run} limited={crowdLimited} />}
        {(run.status === "stopped" || run.status === "failed") && !issues.length && left > 0 && (
          <LastWords seats={seats} runId={run.id} />
        )}
        {been > 0 && !single && (
          <div className={`grid gap-5 ${split ? "lg:grid-cols-[1.5fr_1fr]" : ""}`}>
            <Journey seats={seats} pages={pages} runId={run.id} live={live} />
            {split && <Groups seats={seats} />}
          </div>
        )}
        {seats.length > 0 && !single && (
          <Visitors
            seats={seats}
            runId={run.id}
            note={
              walked.length > 1
                ? `Usually ${Math.round(middle)} steps, from ${walked[0]} to ${walked[walked.length - 1]}`
                : been
                  ? undefined
                  : "Who is going"
            }
          />
        )}
      </div>
    </>
  );
}

function RestartVisit({ run }: { run: Snapshot["run"] }) {
  const billing = run.stop_reason === "credit";
  const settings = ["missing", "removed", "invalid", "denied", "vault"].includes(
    run.stop_reason ?? "",
  );
  return (
    <Card className="mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
      <div role="status" className="min-w-0 flex-1 basis-64 text-sm text-ink-2">
        <Problem
          text={
            run.problem ?? "No steps were recorded. Start again with the same website and goal."
          }
        />
      </div>
      {billing ? (
        <a
          href="https://platform.openai.com/settings/organization/billing/overview"
          target="_blank"
          rel="noreferrer"
          className={button.primary}
        >
          View OpenAI billing
        </a>
      ) : settings ? (
        <Link href="/app/settings" className={button.primary}>
          Open Settings
        </Link>
      ) : (
        <Link href={`/app/new?restart=${run.id}`} className={button.primary}>
          Start again
        </Link>
      )}
    </Card>
  );
}

function LastWords({ seats, runId }: { seats: Seat[]; runId: string }) {
  const gone = seats.filter((s) => s.status === "left" && s.ending);
  return (
    <Card className="p-5 sm:p-6">
      <CardTitle note="This visit ended before the notes were turned into fixes">
        Why {people(gone.length)} gave up
      </CardTitle>
      <ul className="mt-5 grid gap-x-8 gap-y-2 md:grid-cols-2">
        {gone.slice(0, 8).map((s) => (
          <li key={s.id}>
            <Link
              href={`/run/${runId}/visitor/${s.id}?step=${s.steps}`}
              className="group -mx-2 flex h-full gap-3 rounded-lg p-2 transition-colors hover:bg-tint-strong"
            >
              <Avatar persona={s.persona} status={s.status} size={36} />
              <span className="min-w-0 text-sm">
                <span className="font-medium">{s.persona.name}</span>{" "}
                <span className="text-muted">on {pageName(s.last_page ?? "/")}</span>
                <span className="mt-0.5 block text-ink-2">{s.ending}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
