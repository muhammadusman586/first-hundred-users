"use client";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "./ui";

export function OnTheWay({
  at,
  host,
  since,
  away,
}: {
  at: "opening" | "reading";
  host: string;
  since: Date | string;
  away: boolean;
}) {
  const now = at === "opening" ? 0 : 2;
  const steps = [
    ["Opening the website", `Each visitor opens ${host} in their own browser.`],
    ["Looking around", "You see each visitor’s screen and thoughts here."],
    ["Listing what to fix", "Their notes become a short list, worst problem first."],
  ];
  return (
    <Card aria-label="What happens next" className="overflow-hidden">
      <ol className="grid divide-line max-md:divide-y md:grid-cols-3 md:divide-x">
        {steps.map(([title, note], i) => {
          const current = i === now && !away;
          return (
            <li
              key={title}
              aria-current={current ? "step" : undefined}
              className="flex gap-3.5 p-5 sm:p-6"
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full border font-mono text-xs tabular-nums ${current ? "border-brand text-brand" : "border-line text-muted"}`}
              >
                {i < now ? (
                  <Check size={14} strokeWidth={2} aria-label="Done" />
                ) : current ? (
                  <span aria-hidden className="size-2 animate-breathe rounded-full bg-brand" />
                ) : (
                  i + 1
                )}
              </span>
              <div className="min-w-0">
                <h2 className={`font-medium ${current ? "" : "text-ink-2"}`}>{title}</h2>
                <p className="mt-0.5 text-sm wrap-anywhere text-muted">{note}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line bg-tint px-5 py-3.5 text-sm sm:px-6">
        {away ? (
          <p role="status" className="text-ok">
            Visitors are offline right now. Your visit will{" "}
            {at === "opening" ? "start" : "carry on"} when they are back.
          </p>
        ) : at === "opening" ? (
          <>
            <p className="text-ink-2">
              5 visitors took about a minute in our test. Bigger groups take longer.
            </p>
            <Elapsed since={since} />
          </>
        ) : (
          <p className="text-ink-2">The list appears here by itself.</p>
        )}
      </div>
    </Card>
  );
}

function Elapsed({ since }: { since: Date | string }) {
  const [seconds, setSeconds] = useState<number>();
  useEffect(() => {
    const start = new Date(since).getTime();
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [since]);
  if (seconds === undefined) return null;
  return (
    <p className="text-muted">
      Sent{" "}
      <span className="font-mono tabular-nums">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </span>{" "}
      ago
    </p>
  );
}
