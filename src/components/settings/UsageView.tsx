"use client";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { siteStarts, visitBudget } from "@/lib/policy";
import type { settingsUsage } from "@/lib/visitLimits";
import { button, Meter, Setting, type Mood } from "../ui";
import { useLocal, when } from "./when";

type Counted = Awaited<ReturnType<typeof settingsUsage>>;
export type Usage = Omit<Counted, "nextStartAt" | "nextBudgetAt"> & {
  nextStartAt?: string;
  nextBudgetAt?: string;
};

const smallest = visitBudget(1);
const money = (n: number) => `$${n.toFixed(2)}`;

function Amount({
  label,
  value,
  of,
  left,
  children,
}: {
  label: string;
  value: string;
  of: string;
  left: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <span className="mt-1 mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-mono text-2xl font-medium tracking-tight tabular-nums">
            {value}
            <span className="text-base text-muted"> / {of}</span>
          </span>
          <span className="text-sm text-ink-2">{left}</span>
        </span>
        {children}
      </dd>
    </div>
  );
}

function message(usage: Usage, left: number, local: boolean) {
  const at = (iso?: string) => iso && (local ? when(iso) : "…");
  const place = at(usage.nextStartAt);
  const budget = at(usage.nextBudgetAt);
  if (!usage.spendingLimit) return "Your $0 spending limit pauses new visits.";
  if (usage.held) return `${money(usage.held)} is held for your visit in progress.`;
  if (usage.starts >= usage.startLimit)
    return `All ${usage.startLimit} places are used. Start again ${place}.`;
  if (left < smallest)
    return `The smallest visit needs ${money(smallest)}. ${budget ? `More frees up ${budget}.` : "Raise your limit below."}`;
  if (place) return `The next place frees up ${place}.`;
  return "No visits in the last 24 hours.";
}

export function UsageView({ usage }: { usage: Usage | null }) {
  const router = useRouter();
  const local = useLocal();
  const [loading, reload] = useTransition();
  if (!usage)
    return (
      <Setting title="Last 24 hours" note="Visits you started and what they cost.">
        <p role="alert" className="text-sm text-bad">
          Could not load your usage. Your limits still apply.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={() => reload(() => router.refresh())}
          className={button.quiet + " mt-4 min-h-11"}
        >
          <RotateCcw size={15} />
          {loading ? "Loading…" : "Try again"}
        </button>
      </Setting>
    );
  const cap = usage.spendingLimit;
  const used = usage.spent + usage.held;
  const left = Math.max(0, cap - used);
  const full = usage.starts >= usage.startLimit;
  const mood: Mood = left <= 0 ? "ok" : "brand";
  return (
    <Setting
      title="Last 24 hours"
      note={`One visit at a time. Repeats and retries count too. One website can get ${siteStarts} visits in 24 hours from everyone together.`}
    >
      <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <Amount
          label="Visits started"
          value={String(usage.starts)}
          of={String(usage.startLimit)}
          left={full ? "None left" : `${usage.startLimit - usage.starts} left`}
        >
          <span aria-hidden className="grid auto-cols-fr grid-flow-col gap-1">
            {Array.from({ length: usage.startLimit }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full ${i >= usage.starts ? "bg-tint-strong" : full ? "bg-ok-fill" : "bg-brand"}`}
              />
            ))}
          </span>
        </Amount>
        <Amount
          label="AI cost"
          value={money(used)}
          of={money(cap)}
          left={cap ? `${money(left)} left` : "Paused"}
        >
          <Meter
            max={Math.max(cap, 0.01)}
            parts={[
              { value: Math.min(usage.spent, cap), mood },
              { value: Math.min(usage.held, Math.max(0, cap - usage.spent)), mood: "plain" },
            ]}
          />
        </Amount>
      </dl>
      <p className="mt-6 border-t border-line pt-4 text-sm text-ink-2">
        {message(usage, left, local)}
      </p>
    </Setting>
  );
}

export function MonthView({ usage }: { usage: Usage }) {
  const { visits, visitors, cost } = usage.month;
  const month = new Date().toLocaleDateString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });
  return (
    <Setting title="This month" note={`Since 1 ${month}, UTC time. Includes visits you deleted.`}>
      <dl className="grid grid-cols-3 gap-4">
        {[
          ["Visits", visits],
          ["Visitors", visitors],
          ["AI cost", money(cost)],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-mono text-2xl font-medium tracking-tight tabular-nums max-sm:text-xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </Setting>
  );
}
