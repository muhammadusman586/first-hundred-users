"use client";
import { visitMessage } from "@/lib/visitMessage";
import { ArrowLeftRight, CirclePlay } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changes, firstDifference, options, type Change } from "@/lib/limits";
import { visitBudget } from "@/lib/policy";
import type { Run, Step } from "@/lib/types";
import type { Pair, Seat } from "@/lib/views";
import { Avatar } from "./Avatar";
import { Screen } from "./Screen";
import { useSiteProof } from "./SiteProofStep";
import { button, Card } from "./ui";
import { doing, pageName } from "./words";

const variants = { hands: "a mouse", sight: "sharp eyesight", line: "a fast connection" };

export function TryChange({ run, issue, seat }: { run: Run; issue: string; seat: Seat }) {
  const router = useRouter();
  const proof = useSiteProof("Retry");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const available = options(seat.persona);
  if (!available.length || run.status !== "done" || !["left", "reached"].includes(seat.status))
    return null;

  async function start(change: Change) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/runs/${run.id}/retry`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ issue, visit: seat.id, change }),
      });
      const result = await response.json();
      if (proof.required(result)) {
        setBusy(false);
        return;
      }
      proof.reset();
      if (response.ok) return router.push(`/run/${result.id}`);
      setError(visitMessage(result));
    } catch {
      setError("Check past visits before trying again. The connection dropped.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-lg border border-line bg-tint p-4">
      <div className="min-w-0 flex-1 basis-72">
        <h4 className="font-medium">Try one change with {seat.persona.name}</h4>
        <p className="mt-1 text-sm text-muted">
          Same site and goal · {run.may_submit ? "Forms may be sent again" : "Sending stays off"} ·
          AI spending limit ${Math.min(visitBudget(1), run.budget).toFixed(2)}. An answer in
          progress can cost extra.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {available.map((key) => (
          <button key={key} disabled={busy} onClick={() => start(key)} className={button.quiet}>
            <ArrowLeftRight size={16} />
            {busy ? "Starting…" : "Retry with " + variants[key]}
          </button>
        ))}
      </div>
      {proof.step}
      {error && (
        <p role="alert" className="min-w-0 basis-full wrap-anywhere text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

function action(step?: Step) {
  return step
    ? [step.action.replaceAll("_", " "), step.target, "on", pageName(step.page)]
        .filter(Boolean)
        .join(" ")
    : "No step recorded";
}

export const pairTitle = (seat: Seat, change: Change) =>
  seat.status === "reached"
    ? `${seat.persona.name} with ${variants[change]} · ${doing(seat)}`
    : seat.status === "left"
      ? `${seat.persona.name} gave up again, even with ${variants[change]}`
      : `${seat.persona.name} could not finish with ${variants[change]}`;

function Track({
  steps,
  n,
  length,
  person,
  label,
}: {
  steps: Step[];
  n: number;
  length: number;
  person: Pick<Seat, "status" | "goal_outcome">;
  label: string;
}) {
  const { status } = person;
  return (
    <div
      role="img"
      aria-label={`${label}: ${steps.length} steps, ${doing(person)}`}
      className="flex h-6 items-center gap-1"
    >
      {Array.from({ length }, (_, i) => {
        const step = steps[i];
        const end = i === steps.length - 1;
        const look = !step
          ? "h-0.5 bg-tint-strong"
          : end
            ? `h-6 ${status === "reached" ? "bg-good" : status === "left" ? "bg-bad" : "bg-ok-fill"}`
            : step.snag
              ? "h-4 bg-bad opacity-60"
              : "h-4 bg-ink-2 opacity-35";
        return (
          <span
            key={i}
            className={`max-w-8 flex-1 rounded-sm ${look} ${step && i === n - 1 ? "outline-2 outline-offset-2 outline-brand" : ""}`}
          />
        );
      })}
    </div>
  );
}

export function LimitPair({
  pair,
  seat,
  change,
  runId,
}: {
  pair: Pair;
  seat: Seat;
  change: Change;
  runId: string;
}) {
  const { original, before, after, evidence } = pair;
  const difference = firstDifference(before, after);
  const complete = ["reached", "left"].includes(seat.status);
  const n = complete && difference ? difference : evidence.n;
  const labels = changes[change];

  return (
    <Card className="mt-6 overflow-hidden [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-5 py-4 text-sm sm:px-6">
        <p className="min-w-0 flex-1 basis-80 text-ink-2">
          {!complete
            ? "The repeat ended early. The comparison is incomplete."
            : difference
              ? `The first recorded difference was at step ${n}.`
              : "Both visits followed the same recorded steps."}{" "}
          One pair of visits cannot establish the cause.
        </p>
        <Link
          className="font-medium underline decoration-line underline-offset-4 hover:decoration-current"
          href={`/run/${original.run_id}?issue=${pair.rank}`}
        >
          {pair.title}
        </Link>
      </div>
      <div className="grid divide-line max-md:divide-y md:grid-cols-2 md:divide-x">
        {[original, seat].map((person, i) => {
          const steps = i ? after : before;
          const step = steps[n - 1];
          const screen = step ?? steps.at(-1);
          const id = i ? runId : original.run_id;
          return (
            <div className="flex min-w-0 flex-col p-5 sm:p-6" key={person.id}>
              <div className="flex items-center gap-3.5">
                <Avatar persona={person.persona} status={person.status} size={44} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold tracking-tight">{labels[i]}</h2>
                  <p
                    className={`text-sm ${person.status === "reached" ? "text-good" : person.status === "left" ? "text-bad" : "text-muted"}`}
                  >
                    {doing(person)} after {steps.length} {steps.length === 1 ? "step" : "steps"}
                  </p>
                </div>
              </div>
              <div className="mt-5">
                <Track
                  steps={steps}
                  n={n}
                  length={Math.max(before.length, after.length)}
                  person={person}
                  label={labels[i]}
                />
              </div>
              <p className="mt-5 mb-3 text-sm">
                <span className="font-mono text-muted">Step {n}</span>
                <span className="ml-2.5 font-medium">{action(step)}</span>
              </p>
              {screen && (
                <Screen
                  visit={person.id}
                  n={screen.n}
                  page={screen.page}
                  device={person.persona.device}
                  box={screen.box}
                  gone={person.shots_gone}
                  after={person.shots_deleted_after}
                  alt={`${labels[i]}, step ${screen.n}`}
                />
              )}
              {step?.result && <p className="mt-4 text-sm">{step.result}</p>}
              {person.ending && <p className="mt-2 text-sm text-muted">{person.ending}</p>}
              {screen && (
                <div className="mt-auto pt-5">
                  <Link
                    className={button.quiet}
                    href={`/run/${id}/visitor/${person.id}?step=${screen.n}`}
                  >
                    <CirclePlay size={16} strokeWidth={1.75} />
                    Replay from step {screen.n}
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4 border-t border-line bg-tint px-5 py-4 text-sm sm:px-6">
        {evidence.n !== n && (
          <div className="w-full max-w-56">
            <Screen
              visit={original.id}
              n={evidence.n}
              page={evidence.page}
              device={original.persona.device}
              box={evidence.box}
              gone={original.shots_gone}
              after={original.shots_deleted_after}
              alt="Original problem"
            />
          </div>
        )}
        <div className="min-w-0 flex-1 basis-72">
          <Link
            className="font-medium underline decoration-line underline-offset-4 hover:decoration-current"
            href={`/run/${original.run_id}/visitor/${original.id}?step=${evidence.n}&issue=${pair.rank}`}
          >
            Original snag · step {evidence.n}
          </Link>
          <p className="mt-1 text-ink-2">
            {evidence.snag ?? pair.title}{" "}
            {evidence.target && <>Targeted control · {evidence.target}</>}
          </p>
        </div>
      </div>
    </Card>
  );
}
