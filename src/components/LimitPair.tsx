"use client";
import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changes, firstDifference, options, type Change } from "@/lib/limits";
import { visitBudget } from "@/lib/policy";
import type { Run, Step } from "@/lib/types";
import type { Pair, Seat } from "@/lib/views";
import { Screen } from "./Screen";
import { button, Card, Chip } from "./ui";
import { doing, pageName } from "./words";

const variants = { hands: "a mouse", sight: "sharp eyesight", line: "a fast connection" };

export function TryChange({ run, issue, seat }: { run: Run; issue: string; seat: Seat }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const available = options(seat.persona);
  if (!available.length || run.status !== "done" || !["left", "reached"].includes(seat.status)) return null;

  async function start(change: Change) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/runs/${run.id}/retry`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ issue, visit: seat.id, change }),
      });
      const result = await response.json();
      if (response.ok) return router.push(`/run/${result.id}`);
      setError(result.error);
    } catch {
      setError("Check past visits before trying again. The connection dropped.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-4 rounded-lg border border-line bg-tint p-4">
      <h4 className="font-medium">Try one change with {seat.persona.name}</h4>
      <p className="mt-1 text-sm text-ink-2">Same site and goal · {run.may_submit ? "Forms may be sent again" : "Sending stays off"}</p>
      <p className="mt-1 text-sm text-muted">AI spending limit ${Math.min(visitBudget(1), run.budget).toFixed(2)}. An answer in progress can cost extra.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {available.map(key => <button key={key} disabled={busy} onClick={() => start(key)} className={button.primary}>
          <ArrowLeftRight size={16} />{busy ? "Starting…" : "Retry with " + variants[key]}
        </button>)}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
    </div>
  );
}

function action(step?: Step) {
  return step ? [step.action.replaceAll("_", " "), step.target, "on", pageName(step.page)].filter(Boolean).join(" ") : "No step recorded";
}

export function LimitPair({ pair, seat, change, runId }: { pair: Pair; seat: Seat; change: Change; runId: string }) {
  const { original, before, after, evidence } = pair;
  const difference = firstDifference(before, after);
  const complete = ["reached", "left"].includes(seat.status);
  const n = complete && difference ? difference : evidence.n;
  const labels = changes[change];

  return (
    <Card className="mt-6 overflow-hidden [overflow-wrap:anywhere]">
      <div className="border-b border-line p-5 sm:p-6">
        <Link className="text-sm font-medium underline underline-offset-4" href={`/run/${original.run_id}?issue=${pair.rank}`}>{pair.title}</Link>
        <h2 className="mt-2 text-xl font-semibold tracking-tight">{original.persona.name} tried again with {variants[change]}</h2>
        <p className="mt-1 text-sm text-ink-2">{!complete ? "The repeat ended early. The comparison is incomplete." : difference ? `The first recorded difference was at step ${n}.` : "Both visits followed the same recorded steps."} One pair of visits cannot establish the cause.</p>
      </div>
      <div className="grid divide-line max-sm:divide-y sm:grid-cols-2 sm:divide-x">
        {[original, seat].map((person, i) => {
          const steps = i ? after : before;
          const step = steps[n - 1];
          const screen = step ?? steps.at(-1);
          const id = i ? runId : original.run_id;
          return (
            <div className="min-w-0 p-5 sm:p-6" key={person.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{labels[i]}</h3>
                <Chip mood={person.status === "reached" ? "good" : "plain"}>{doing[person.status]}</Chip>
              </div>
              <p className="my-3 text-sm text-ink-2">Step {n} · {action(step)}</p>
              {screen && <Screen visit={person.id} n={screen.n} page={screen.page} device={person.persona.device} box={screen.box} alt={`${labels[i]}, step ${screen.n}`} />}
              {step?.result && <p className="mt-3 text-sm">{step.result}</p>}
              {person.ending && <p className="mt-2 text-sm text-muted">{person.ending}</p>}
              {screen && <Link className={button.quiet + " mt-4"} href={`/run/${id}/visitor/${person.id}?step=${screen.n}`}>Replay from step {screen.n}</Link>}
            </div>
          );
        })}
      </div>
      <div className="border-t border-line bg-tint px-5 py-4 text-sm sm:px-6">
        <Link className="font-medium underline underline-offset-4" href={`/run/${original.run_id}/visitor/${original.id}?step=${evidence.n}&issue=${pair.rank}`}>Original snag · step {evidence.n}</Link>
        {evidence.n !== n && <div className="mt-3 max-w-md"><Screen visit={original.id} n={evidence.n} page={evidence.page} device={original.persona.device} box={evidence.box} alt="Original problem" /></div>}
        <p className="mt-1 text-ink-2">{evidence.snag ?? pair.title} {evidence.target && <>Targeted control · {evidence.target}</>}</p>
      </div>
    </Card>
  );
}
